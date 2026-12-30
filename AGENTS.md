# Project development instructions

- Before making changes, follow the branch and pull request rules in [CONTRIBUTING.md](CONTRIBUTING.md).
- Before implementation read docs/requirements.md, docs/architecture.md, docs/domain.md and docs/code-style.md.
- Use Angular 22 standalone features and a single Signals AppStore, with feature-level UI state only.
- Keep Domain and Application free of Angular, UI, Electron and IO.
- Prefer typed functions and classes only as needed. Respect agreed rules and document additional assumptions.
- Write tests for every new rule. Run npm run check before delivery.
- Keep the browser and the Linux and Windows Electron builds in sync. Ensure touch targets remain at least 48 CSS pixels.

## Release governance

- Start every session with [workflow](docs/development-process.md), [roles](docs/agent-roles.md) and [release checklist](docs/release-process.md). Recover scope and progress from GitHub. Write Issues, PR summaries and handoffs in Russian.
- The owner alone selects scope, starts development, accepts a specific RC and merges into main. Never push to main, merge into main, enable auto-merge, bypass protection or delete a release branch.
- Only merge task PRs into the active release/* after independent review and passing checks on the latest revision. Never approve your own work. If evidence or access is missing, record the blocker.
- Use Refs #N. Keep release Issues open until publication is verified. Record each acceptance defect in a linked Issue with the RC number.
