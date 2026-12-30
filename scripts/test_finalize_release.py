import unittest

from finalize_release import finish


class FinalizeTest(unittest.TestCase):
    def setUp(self):
        names = ["Darts-Tournament-1.2.3-x64.exe", "Darts-Tournament-1.2.3-x86_64.AppImage",
                 "latest-linux.yml", "latest.yml"]
        self.release = dict(tag_name="v1.2.3", draft=False, prerelease=False, html_url="example",
                            assets=[dict(name=n, state="uploaded", size=1) for n in names])
        self.issue = dict(number=4, milestone=dict(number=8), state="open",
                          labels=[dict(name="type:bug"), dict(name="status:accepted")])
        self.items = [self.issue]
        self.milestone = dict(number=8, title="v1.2.3", state="open")
        self.responses = {
            "releases/tags/v1.2.3": self.release,
            "git/ref/tags/v1.2.3": {"object": dict(sha="abc", type="commit")},
            "git/ref/heads/release/1.2.3": {},
            "milestones?state=all&per_page=100": [self.milestone],
            "issues?milestone=8&state=open&per_page=100": self.items,
            "labels/status%3Adone": {},
            "issues/4": self.issue,
        }
        self.writes = []

    def request(self, path, **patch):
        if not patch:
            return self.responses[path]
        self.writes.append((path, patch))
        if path == "issues/4":
            self.items.clear()
        if path == "milestones/8":
            self.milestone.update(patch)

    def test_completion_and_retry(self):
        finish("v1.2.3", "abc", self.request)
        finish("v1.2.3", "abc", self.request)
        self.assertEqual(self.writes, [
            ("issues/4", dict(state="closed", state_reason="completed", labels=["type:bug", "status:done"])),
            ("milestones/8", dict(state="closed")),
        ])

    def reject(self, sha="abc"):
        with self.assertRaises(ValueError):
            finish("v1.2.3", sha, self.request)
        self.assertFalse(self.writes)

    def test_wrong_commit(self):
        self.reject("other")

    def test_unpublished(self):
        self.release["draft"] = True
        self.reject()

    def test_missing_package(self):
        self.release["assets"].pop(0)
        self.reject()

    def test_missing_linux_package(self):
        self.release["assets"].pop(1)
        self.reject()

    def test_wrong_linux_package(self):
        for name in ("Darts-Tournament-1.2.3-arm64.AppImage",
                     "Darts-Tournament-1.2.2-x86_64.AppImage"):
            with self.subTest(name=name):
                self.release["assets"][1]["name"] = name
                self.reject()

    def test_pending_issue_blocks_all_writes(self):
        self.items.append(dict(self.issue, number=5, labels=[]))
        self.reject()

    def test_open_pr_blocks_all_writes(self):
        self.issue["pull_request"] = {}
        self.reject()

    def test_wrong_milestone(self):
        self.milestone["title"] = "v2.0.0"
        self.reject()
