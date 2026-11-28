# Design Document: deploy

## Overview

```
push to main
  └─ build job (ubuntu-latest)
       checkout ─ pnpm/action-setup ─ setup-node (cache pnpm) ─ pnpm install --frozen-lockfile
       pnpm test ─ pnpm verify ─ pnpm build
       node scripts/assemble-site.mjs _site
       actions/configure-pages ─ actions/upload-pages-artifact (path: _site)
  └─ deploy job (needs: build, environment: github-pages)
       actions/deploy-pages
```

```
_site/
  .nojekyll
  index.html            links to ./midnight-ward/ and ./scare-cue/
  midnight-ward/        = apps/midnight-ward/dist
  scare-cue/            = apps/scare-cue/dist
```

## The workflow

`pnpm/action-setup` is called without a `version`, so it reads `packageManager` from `package.json` (D1.5). `actions/setup-node` uses Node 22 and `cache: pnpm`. The three checks run as separate steps, so the log says which one failed. `pnpm build` builds every workspace package, including the MCP server bundle, which is also a useful check on CI. `configure-pages` runs in the build job before the upload, as GitHub's starter workflow does. The deploy job has `permissions: pages: write, id-token: write` through the workflow-level permissions and `environment: { name: github-pages, url: ${{ steps.deployment.outputs.page_url }} }`.

The concurrency group is `pages` with `cancel-in-progress: false`, so a second push waits for a running deployment instead of cutting it off.

The repository must have Pages set to `Source: GitHub Actions`. That is a setting in the repository, not a file, so the README says it once.

## The assemble script

`scripts/assemble-site.mjs` exports `assembleSite({ root, out })` and runs it when called as a script (`node scripts/assemble-site.mjs [out]`, default `_site`). It checks that `apps/midnight-ward/dist/index.html` and `apps/scare-cue/dist/index.html` exist, throws `missing build: apps/scare-cue/dist (run pnpm build)` otherwise, removes `out`, copies both folders with `fs.cpSync`, writes `.nojekyll` and `index.html`, and returns the list of files. The folder `_site` is added to `.gitignore`.

The index page is one HTML file with inline CSS in the palette (ink, parchment, amber), two links and a one-line description for each app. The apps load the Google Fonts stylesheet themselves. The index uses system fonts.

## Sub-path safety

Both apps build with `base: './'` (M1.1, C1.1). Midnight Ward routes through `location.hash`, and Scare Cue is one page, so no route needs a server rewrite. The deploy test:

1. Builds both apps with Vite's JavaScript API into a temporary folder (each build takes well under a second).
2. Assembles a site from them in another temporary folder.
3. Reads the three `index.html` files, takes every `src` and `href`, resolves it with `new URL(url, 'https://kinopi-studio.github.io/haunt-kit/<app>/')`, drops the origin and the `/haunt-kit/` prefix, and checks that the file exists in the site.
4. Scans the app sources for a leading-slash URL in a script, link or `fetch`.

The workflow file is checked as text with a small YAML reader (a line-based check of keys and step order, since the workspace has no YAML parser; the file stays within a simple subset: maps, lists and scalar strings).

## Tests

`packages/haunt-kit/test/deploy.test.ts`, next to the other tests that read the whole repository: workflow checks (D1), assemble checks with fake `dist` folders (D2), the real build and sub-path check (D3), the README links, and a coverage test for the `D` ids.

## Out of scope

Custom domain, preview deployments, caching.
