# Requirements Document: deploy

## Introduction

This spec publishes both apps as one GitHub Pages site. A workflow in `.github/workflows/pages.yml` tests, verifies, builds and deploys on every push to `main`. Midnight Ward is served at `/midnight-ward/` and Scare Cue at `/scare-cue/`, with a tiny index page at the root that links to both. The live URLs are:

- https://kinopi-studio.github.io/haunt-kit/midnight-ward/
- https://kinopi-studio.github.io/haunt-kit/scare-cue/

It builds on the build requirements of `midnight-ward` (M1.1) and `scare-cue` (C1.1), which say both builds use relative URLs. It does not cover a custom domain, previews of pull requests, caching headers or analytics.

Terms:

- **Site**: the folder uploaded to Pages. It holds `index.html`, `midnight-ward/` and `scare-cue/`.
- **Assemble**: copy the two `dist` folders into the site and write the index page.

Requirement ids (`D1.1`, `D1.2`, ...) are used as test-name prefixes.

## Requirements

### Requirement 1: The workflow

**User Story:** As the maintainer, I want a push to `main` to publish only a tested build, so that a broken level never goes live.

#### Acceptance Criteria

- **D1.1** THE file `.github/workflows/pages.yml` SHALL run on `push` to `main`, and MAY also run on `workflow_dispatch`.
- **D1.2** THE workflow SHALL grant only `contents: read`, `pages: write` and `id-token: write`, and SHALL use one concurrency group for Pages that does not cancel a deployment in progress.
- **D1.3** THE build job SHALL check out the code, install pnpm, set up Node, run `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm verify` and `pnpm build`, in that order, and SHALL fail the run when any of them fails.
- **D1.4** THE workflow SHALL assemble the site, then use `actions/configure-pages`, `actions/upload-pages-artifact` and `actions/deploy-pages`, with the deploy in its own job that needs the build job and uses the `github-pages` environment with its page URL.
- **D1.5** THE pnpm version SHALL come from the `packageManager` field of the root `package.json`, and the Node version SHALL be at least the `engines.node` of the root `package.json`.

### Requirement 2: The site

**User Story:** As a judge, I want one address with both apps under it, so that I can open either from the README.

#### Acceptance Criteria

- **D2.1** WHEN the site is assembled, `midnight-ward/` SHALL hold the files of `apps/midnight-ward/dist` and `scare-cue/` SHALL hold the files of `apps/scare-cue/dist`, with nothing else added to them.
- **D2.2** THE root `index.html` SHALL be a small page in English that names Haunt Kit, links to `./midnight-ward/` and `./scare-cue/` with relative URLs, and loads no script and no file other than the fonts of the apps.
- **D2.3** THE assemble step SHALL stop with a message that names the folder when a `dist` folder is missing, and SHALL replace an existing site folder instead of mixing builds.
- **D2.4** THE site SHALL include a `.nojekyll` file, so that Pages serves the `assets` folders as they are.

### Requirement 3: Sub-paths

**User Story:** As a judge, I want both apps to work under `/haunt-kit/<app>/`, so that the live links open without a blank page.

#### Acceptance Criteria

- **D3.1** EVERY `src` and `href` in the built `index.html` of each app SHALL be a relative URL (`./assets/...`), a `data:` URL, or an `https:` URL to Google Fonts.
- **D3.2** WHEN each URL is resolved against `https://kinopi-studio.github.io/haunt-kit/<app>/`, THE file it names SHALL exist in the assembled site.
- **D3.3** THE apps SHALL NOT use an absolute path that starts with `/` in their source for a script, style, image or fetch, and SHALL use the URL hash for navigation (Midnight Ward), so that no server rewrite is needed.
- **D3.4** THE README SHALL name the two live URLs above.
- **D3.5** THE workspace SHALL have at least one test whose name starts with each requirement id in this file.
