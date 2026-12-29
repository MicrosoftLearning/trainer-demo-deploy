# Site (v2 — Astro)

This folder is the v2 implementation of
<https://microsoftlearning.github.io/trainer-demo-deploy/>.

It currently lives in parallel to the legacy Docusaurus tree (repo
root + `src/`). After production cutover the legacy tree will be moved
under `legacy/` and this folder either becomes the repo root or its
contents move up one level.

## Quick start

Use Node.js 22.23.4 or later, as required by the patched Astro release. CI uses Node.js 26.
The css-what override supplies the patched ESM parser to SVGO; selector and SVG regression tests cover this boundary.
SVGO's CSS-select consumer is upgraded to major 7 alongside domutils 4.1.2; do not upgrade domutils alone.
The semver override keeps major 7 on its patched range parser. Deep DOM and SVG regression tests cover these updates.

```powershell
cd site
npm install
npm run dev
```

The dev server runs on <http://localhost:4321>. The shared assets
(`static/templates.json`, `static/img/`, `static/templates/images/`,
`static/arch/`) are served as if they sat at the public root.

## Useful scripts

| Command                | What it does                                              |
| ---------------------- | --------------------------------------------------------- |
| `npm run dev`          | Astro dev server with HMR                                 |
| `npm run build`        | Static build to `site/dist/`                              |
| `npm run preview`      | Serve the built `dist/` locally                           |
| `npm run validate:opx` | Validate every `*.opx.yaml` script                        |
| `npm run check:links`  | Grep built HTML for unprefixed absolute paths             |
| `npm run test`         | Run Vitest unit tests                                     |
| `npm run check`        | Run `astro check` (TS + Astro diagnostics)                |

## GitHub stars

Catalog cards show positive GitHub star counts from `../static/scenario-stars.json`.
Zero and unknown counts are hidden. Counts are fetched server-side, never by visitors' browsers.

The **Refresh GitHub stars (weekly)** workflow runs Mondays at 06:00 UTC and can also be started manually.
It commits a changed snapshot to `main` and starts the existing website deployment to publish the new counts.
No deployment is started when counts are unchanged.
Failed requests retain previous counts where available, log warnings, and mark the refresh workflow as failed.
Successful updates can still be committed and published during a partial refresh.
The workflow requires repository contents/actions write permissions; no additional token secret is required.

For a local refresh, run `npm run fetch-stars` from the repository root with `GITHUB_TOKEN` set in your environment.
Do not commit the token. Regular manual site deployments use the current committed snapshot.

## Prod-like local preview (with the production base path)

```powershell
$env:BASE_PATH = "/trainer-demo-deploy/"
$env:SITE_URL  = "https://microsoftlearning.github.io"
npm run build
npm run preview
Remove-Item Env:BASE_PATH
Remove-Item Env:SITE_URL
```

## Layout

```
site/
├── astro.config.mjs
├── package.json
├── tsconfig.json
├── scripts/
│   ├── validate-opx.mjs
│   └── check-links.mjs
└── src/
    ├── components/
    │   ├── catalog/                 # Card grid, panel, filters, search
    │   ├── orchestrator-preview/    # OPX runtime + step components + carousel
    │   └── shared/                  # Header, Footer, ThemeToggle, FeatureCard
    ├── data/
    │   └── tags.ts                  # TagType + Tag metadata
    ├── layouts/
    │   └── Base.astro
    ├── lib/
    │   ├── markdown.ts              # Tiny inline-only markdown renderer
    │   ├── opx.ts                   # Zod schema + script loader
    │   ├── opx-yaml.ts              # Vite glob loader for *.opx.yaml
    │   ├── templates.ts             # Catalog data: templates + author helpers
    │   └── url.ts                   # `withBase(path)` helper
    ├── pages/
    │   ├── index.astro
    │   ├── gallery.astro
    │   ├── byod-azure.astro
    │   ├── byod-copilot-studio.astro
    │   ├── contribute.md
    │   ├── faq/
    │   └── getting-started.md
    ├── scripts/                     # *.opx.yaml carousel scripts
    └── styles/
        └── globals.css              # Tailwind v4 entry + @theme tokens
```

Things to be aware of:

- **Never** hard-code absolute paths starting with `/`. Use
  `withBase(path)` from `src/lib/url.ts` or `import.meta.env.BASE_URL`.
- **OPX counter math is enforced.** `sum(advances.*) === meta.*`.
  Validation fails CI.
- **Use `npm install`, not `npm ci`.** The lockfile is generated on
  Windows and is missing the Linux-only optional binaries for rollup
  and esbuild; `npm install` reconciles the lockfile to the runner's
  platform without aborting.
