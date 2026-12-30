"""Finish the exact published milestone. Runs only after the stable release job."""

import json
import os
import re
import subprocess


def api(path, **patch):
    command = ["gh", "api", f"repos/{os.environ['GITHUB_REPOSITORY']}/{path}"]
    if patch:
        command.extend(["--method", "PATCH", "--input", "-"])
    else:
        command.extend(["--paginate", "--slurp"])
    result = subprocess.run(command, input=json.dumps(patch) if patch else None,
                            check=True, capture_output=True, text=True)
    data = json.loads(result.stdout)
    if patch:
        return data
    if isinstance(data[0], list):
        return [item for page in data for item in page]
    return data[0]


def finish(tag, sha, request=api):
    if not re.fullmatch(r"v[0-9]+\.[0-9]+\.[0-9]+", tag):
        raise ValueError("Invalid stable version")
    release = request(f"releases/tags/{tag}")
    ref = request(f"git/ref/tags/{tag}")
    if (release["draft"] or release["prerelease"] or release["tag_name"] != tag
            or ref["object"]["sha"] != sha or ref["object"]["type"] != "commit"):
        raise ValueError("Expected published stable release at workflow SHA")
    names = {a["name"] for a in release["assets"] if a["state"] == "uploaded" and a["size"] > 0}
    # electron-builder uses different architecture labels for NSIS and AppImage.
    stem = f"Darts-Tournament-{tag[1:]}"
    missing = {f"{stem}-x64.exe", f"{stem}-x86_64.AppImage", "latest.yml", "latest-linux.yml"} - names
    if missing:
        raise ValueError(f"Missing release files: {missing}")
    request(f"git/ref/heads/release/{tag[1:]}")
    milestone, = [m for m in request("milestones?state=all&per_page=100") if m["title"] == tag]
    number = milestone["number"]
    issues = request(f"issues?milestone={number}&state=open&per_page=100")
    plan = []
    for issue in issues:
        labels = [label["name"] for label in issue["labels"]]
        if ("pull_request" in issue or issue["milestone"]["number"] != number
                or [x for x in labels if x.startswith("status:")] != ["status:accepted"]):
            raise ValueError(f"Unaccepted or unexpected item #{issue['number']}")
        plan.append((issue["number"], labels))
    if milestone["state"] == "closed":
        if plan:
            raise ValueError("Closed milestone still contains open work")
        return
    request("labels/status%3Adone")
    for item, labels in plan:
        current = request(f"issues/{item}")
        if (current["state"] != "open" or current["milestone"]["number"] != number
                or [label["name"] for label in current["labels"]] != labels):
            raise ValueError(f"Issue #{item} changed during finalization")
        request(f"issues/{item}", state="closed", state_reason="completed",
                labels=["status:done" if x == "status:accepted" else x for x in labels])
        print(f"Closed #{item} for {release['html_url']}")
    if request(f"issues?milestone={number}&state=open&per_page=100"):
        raise ValueError("Milestone still has open work")
    request(f"milestones/{number}", state="closed")
    print(f"Completed {tag} — {release['html_url']}")


if __name__ == "__main__":
    finish(os.environ["TAG"], os.environ["GITHUB_SHA"])
