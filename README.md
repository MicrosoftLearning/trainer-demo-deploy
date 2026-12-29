# Welcome!

If you are looking for the Trainer Demo Deploy site, please visit our main site: https://aka.ms/trainer-demo-deploy. You'll find all the latest deployments there.


# Website

[![Deploy to GitHub Pages](https://github.com/Azure/awesome-azd/actions/workflows/deploy-docusaurus.yml/badge.svg)](https://github.com/Azure/awesome-azd/actions/workflows/deploy-docusaurus.yml)

[![pages-build-deployment](https://github.com/Azure/awesome-azd/actions/workflows/pages/pages-build-deployment/badge.svg)](https://github.com/Azure/awesome-azd/actions/workflows/pages/pages-build-deployment)

This website is built using [Docusaurus 2](https://docusaurus.io/), a modern static website generator.

Requires Node.js 20.19+ (20.x), 22.12+ (22.x), or 24+ for synchronous ESM loading and Jest support.
The separate [Astro site](site/README.md) requires Node.js 22.23.4 or later.

### Installation

```
$ npm ci
```

### Local Development

```
$ npm run start
```

### Local Development (Docker)

Dev server (hot reload):

```
$ docker compose up --build dev
```

Then open:

`http://localhost:3000/trainer-demo-deploy/`

### Local Development (Docker)

Dev server (hot reload):

```
$ docker compose up --build dev
```

Then open:

`http://localhost:3000/trainer-demo-deploy/`

### Local Development (Dev Container)

If you use VS Code, you can develop in a preconfigured container:

1. Install the **Dev Containers** extension.
2. Run **Dev Containers: Reopen in Container**.
3. The container runs `npm ci` on first create. Then start the dev server:

```
$ npm run start
```

This command starts a local development server and opens up a browser window. Most changes are reflected live without having to restart the server.

Note: this site is configured for GitHub Pages with a base URL of `/trainer-demo-deploy/`, so the local URL is typically:

`http://localhost:3000/trainer-demo-deploy/`

### Build

```
$ npm run build
```

This command generates static content into the `build` directory and can be served using any static contents hosting service.

### Serve the production build (optional)

```
$ npm run serve
```

Then open:

`http://localhost:3000/trainer-demo-deploy/`

### Serve the production build (Docker)

```
$ docker compose --profile prod up --build prod
```

Then open:

`http://localhost:8080/trainer-demo-deploy/`

### Serve the production build (Docker)

```
$ docker compose --profile prod up --build prod
```

Then open:

`http://localhost:8080/trainer-demo-deploy/`

### Tests

```
$ npm test
```

### Deployment

This repo deploys to GitHub Pages via GitHub Actions (see `.github/workflows/test-deploy.yml`).

## Dependency security maintenance

The root manifest overrides Docusaurus's `tinypool`, `serialize-javascript`, and `websocket-driver`
dependencies to patched releases. Keep these overrides until their upstream parents permit the patched versions.
The dependency compatibility tests cover worker option isolation and WebSocket handshakes and messaging.

Both sites override css-what to patched 8.1 or later. Its selector token types remain compatible with the existing
CSS-select consumers; regression tests cover deep selectors, escaped delimiters, SVG styles, and HTML selection.
Keep this override until the selector parents permit the patched parser themselves.

The root `domutils` workspace is a compatibility adapter, not a backport of vulnerable DOM code.
It delegates to upstream `domutils` 4.1.2 (installed as `patched-domutils`) and restores only the six
`domhandler` exports removed in domutils 4. Cheerio, cheerio-select, CSS-select, and htmlparser2 use scoped overrides
to select this workspace until their published versions support the patched API.
Keep `packages/domutils-compat` available when installing or building the legacy site.
Regression tests cover deep DOM traversal, bounded feed output, subset removal, Cheerio manipulation, and SVG rendering.
Remove the adapter and its overrides together once upstream consumers support domutils 4.

The parse5 8 upgrade includes its matching htmlparser2 adapter and hast-util-raw 9.2.2.
Semver and postcss-selector-parser retain their existing major versions through version-scoped patch overrides.
The patched HTTP cache policy rejects wildcard Vary responses; regression tests also cover malformed HTML surrogates
and adversarial selector/version ranges.

Jest and babel-jest use major 30 together. Babel coverage uses test-exclude 8, patched glob 14, and minimatch 11
through overrides, so no consumers depend on glob's obsolete callback API.
TypeScript tests use Babel; the unused ts-jest was removed.
Run `npm test -- --runInBand --coverage` after changing this toolchain, not just the normal test suite.
SockJS uses a scoped UUID 11 override; tests verify its v4 connection IDs and the patched UUID buffer bounds check.

Webpack stays on the patched 5.104.x line because 5.113 rejects options passed by Docusaurus's WebpackBar plugin.
DocSearch's AI SDK packages stay on a coordinated patched set; newer patches introduce a vulnerable Undici 5 dependency.
The unused ideal-image plugin was removed rather than overriding its incompatible, vulnerable sharp dependency.

After changing dependencies, run `npm ci`, `npm test -- --runInBand`, `npm run build`, and `npm audit`.
Validate the Astro site separately using its documented scripts.
Do not use `npm audit fix --force`: its suggested parent downgrades are not compatible remediation.
