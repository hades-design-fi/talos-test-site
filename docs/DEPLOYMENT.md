# Deployment – GitHub Pages

Every customer project has its **own repository** and its own GitHub Pages site. The starter
itself is never deployed. Creating repositories, pushing and publishing happen only in a
customer project, only to that customer's repository, and only when publication is authorised
(Master Prompt §16). Never modify existing repositories, DNS, Cloudflare, domains or Pages
settings of another project.

## How it works

- `npm run build` writes static HTML for every route (`docs/TECHNICAL_ARCHITECTURE.md` §5):
  `/palvelut` → `palvelut.html` + `palvelut/index.html`, unknown URLs → `404.html` (HTTP 404).
  Direct links, refreshes of nested routes and deep links work without SPA redirect tricks.
- `.github/workflows/deploy.yml` builds, tests and publishes `dist/` with the official Pages
  actions (Pages source: **GitHub Actions**). `.nojekyll` is always written.
- `npm run preview` / the Playwright suite serve `dist/` with a server that mimics GitHub Pages
  (base path, `.html` resolution, directory redirects, case-sensitive paths, 404.html, gzip).

| Mode | URL | Base path | Indexing |
|---|---|---|---|
| Demo | `https://<owner>.github.io/<repository>/` | `/<repository>/` | `noindex` everywhere, robots.txt allows crawling, no sitemap, no CNAME |
| Production (custom domain) | `deployment.productionUrl`, e.g. `https://www.yritys.fi/` | `/` | `index, follow`, canonical, hreflang, sitemap.xml, CNAME |
| Production on github.io | `https://<owner>.github.io/<repository>/` | `/<repository>/` | as above; robots.txt is ignored by crawlers below the host root |

The base path follows `site.config.ts` automatically (demo: `deployment.repository`;
production: the path of `productionUrl`). `BASE_PATH`/`SITE_URL` override it for one build.

## Workflows

| Workflow | Trigger | Does |
|---|---|---|
| `ci.yml` | every push and pull request | lint, typecheck, unit tests, build, `check`, `check:secrets`, browser tests. **Never deploys.** |
| `deploy.yml` | push to `main`, manual run | the same checks + `verify:deploy`, then publishes – **only if `DEPLOY_ENABLED` is `true`** |

### Deployment safeguards

1. **Opt-in per repository.** `deploy.yml` is skipped unless the repository variable
   `DEPLOY_ENABLED` is `true`. New projects (and the starter) therefore never publish by
   accident, even if pushed.
2. **Deployment gate** – `npm run verify:deploy` blocks the publication when:
   - the build is the starter itself or still has the starter's name;
   - `site.config.ts → deployment.repository` / `githubOwner` do not match the repository
     being deployed (`GITHUB_REPOSITORY`) – catches copied or unconfigured projects;
   - the starter test interface (`src/examples`) or a `TODO` placeholder is in the build;
   - the URL is not https, or Zeus add-ons are selected on another package;
   - **demo:** a page lacks `noindex` or the footer notice, or a CNAME/sitemap exists;
   - **production:** no authorised `productionUrl` (or an example domain), the build URL differs
     from it, "Konseptidemo" remains, the home page is not indexable, the sitemap or CNAME is
     wrong, or a visible form is not connected to its backend.
3. **Full test suite** – static checks, secret scan and Playwright must pass first.
4. **One deployment at a time**; a running deployment is never cancelled.

## Publish a new demo (customer project, when authorised)

```powershell
cd "C:\VERKKOSIVUT\Yritys Oy"
npm run validate                                   # everything green locally
gh repo create <owner>/<repository> --public --source . --remote origin   # only when authorised
gh api -X POST repos/<owner>/<repository>/pages -f build_type=workflow   # Pages source: GitHub Actions
gh variable set DEPLOY_ENABLED --body true --repo <owner>/<repository>
git push -u origin main                            # triggers deploy.yml
gh run watch                                       # follow the run
```

`<repository>` must equal `site.config.ts → deployment.repository` (set by `--repo` at
initialisation) and `<owner>` must equal `deployment.githubOwner` if it is set. Then verify the
live site, for example `LIVE_URL=https://<owner>.github.io npx playwright test --project=desktop`.

Before `verify:deploy` can pass, the real design must replace `src/examples` – a starter test
interface is never published.

## Production transition (only after the customer has authorised it)

1. Collect approvals: final content, verified company information, privacy notice, the
   production domain, and which Zeus add-ons are bought.
2. `site.config.ts`: `mode: 'production'`, `deployment.productionUrl: 'https://www.<domain>/'`,
   verified `business` facts, `seo.ogImage`.
3. Contact form: create the invisible Turnstile widget (`npm run turnstile -- create`), set up
   `apps-script/` (README there) in the agreed Google account and add the repository variables
   `FORM_ENDPOINT` and `TURNSTILE_SITE_KEY`. Send one real test message.
   Privacy notice: set `privacy.updated` and the customer's `privacy.retention`, and have the
   customer approve the generated text on the production preview.
4. Zeus add-ons: analytics → `integrations.analytics.selected: true` + `ANALYTICS_ID` + a
   non-misleading consent UI; booking/payments → connect the customer's tenant of the existing
   Hades Design booking platform per its documentation, on the computer where the platform is
   installed. If it is not available there, report the missing dependency – never build a
   replacement (`Zeus.md` §4).
5. `npm run validate` and `npm run verify:deploy` locally (with the production variables).
6. Custom domain: the build writes `CNAME`; with Actions-based Pages the domain is set in
   **Settings → Pages → Custom domain**. DNS changes are made by the domain owner (A/AAAA
   records to GitHub Pages and a `www` CNAME to `<owner>.github.io`) – never by this project.
   After DNS has propagated, enable **Enforce HTTPS**.
7. Verify the live site: canonical URLs, sitemap, robots.txt, no "Konseptidemo", the form
   delivers, no tracking without consent.

Keep the demo repository unchanged if it must remain available, or deploy production from the
same repository once the customer has approved it.

## Rollback

Re-run the last good `Deploy to GitHub Pages` run (Actions → the run → *Re-run all jobs*) or
revert the faulty commit on `main` and push. To take a site offline without deleting anything,
set `DEPLOY_ENABLED` to `false` and unpublish it in Settings → Pages.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Deploy workflow shows "skipped" | `DEPLOY_ENABLED` is not `true` for this repository |
| `Repository mismatch` in the gate | `deployment.repository` differs from the GitHub repository name |
| Assets 404 on the live site | wrong base path – check `deployment.repository` / `productionUrl` |
| Page works locally but 404 live | link with different letter case (Pages is case-sensitive; `npm run check` reports it) |
| Vitest: "Cannot read properties of undefined (reading 'config')" | started directly from a `c:\` cwd on Windows – use `npm test` |
| Actions warn about the Node runtime of an action | bump the action major version when GitHub publishes a newer one |
