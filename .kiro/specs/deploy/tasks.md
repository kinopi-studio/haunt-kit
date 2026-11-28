# Implementation Plan: deploy

Run the tests and the build after each task, fix failures, tick the box, and commit with `spec(task N.N): <short description>`. Do not push. The apps and the MCP server come first, because the workflow builds all of them.

- [ ] 1.1 Assemble script
  - `scripts/assemble-site.mjs`, `_site` in `.gitignore`.
  - Tests with fake `dist` folders: the layout, the copy is exact, `.nojekyll`, the index links, a missing folder message, a second run replaces the first.
  - _Requirements: D2.1, D2.2, D2.3, D2.4_

- [ ] 1.2 Workflow and sub-path checks
  - `.github/workflows/pages.yml`, the sub-path test with real builds, the README links.
  - Tests: triggers, permissions, concurrency, step order, the three actions, deploy job, pnpm and Node versions against `package.json`, every URL of the three pages resolves under `/haunt-kit/`, no leading-slash URLs in the sources, the README names both URLs, a coverage test for the `D` ids.
  - _Requirements: D1.1, D1.2, D1.3, D1.4, D1.5, D3.1, D3.2, D3.3, D3.4, D3.5_
