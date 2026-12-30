# Project development instructions

- Before making changes, follow the branch and pull request rules in [CONTRIBUTING.md](CONTRIBUTING.md).
- Before implementation read docs/requirements.md, docs/architecture.md, docs/domain.md and docs/code-style.md.
- Use Angular 22 standalone features and a single Signals AppStore, with feature-level UI state only.
- Keep Domain and Application free of Angular, UI, Electron and IO.
- Prefer typed functions and classes only as needed. Respect agreed rules and document additional assumptions.
- Write tests for every new rule. Run npm run check before delivery.
- Keep the browser and the Linux and Windows Electron builds in sync. Ensure touch targets remain at least 48 CSS pixels.
