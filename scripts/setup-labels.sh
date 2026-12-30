#!/usr/bin/env bash
set -euo pipefail
repo=grravve/darts-tournament
existing=$(gh label list --repo "$repo" --limit 1000 --json name --jq '.[].name')
while read -r label color; do
  if ! grep -Fxq "$label" <<< "$existing"; then
    gh label create "$label" --repo "$repo" --color "$color"
  fi
done <<'LABELS'
type:feature 0969da
type:bug 0969da
type:improvement 0969da
type:rework 0969da
type:refactoring 0969da
type:docs 0969da
type:infra 0969da
type:test 0969da
priority:critical b60205
priority:high d93f0b
priority:medium fbca04
priority:low 0e8a16
status:backlog 8250df
status:needs-clarification 8250df
status:planned 8250df
status:in-progress 8250df
status:review 8250df
status:ready-for-testing 8250df
status:rework 8250df
status:accepted 8250df
status:done 8250df
LABELS
