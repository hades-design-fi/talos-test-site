# Technical architecture

Read this before changing anything in `src/core`, the scripts or the workflows. Changes there
are starter improvements (see the maintenance policy in README.md); project work happens in the
project files listed in §2.

## 1. Principles

- **Engineering is standardised, design is not.** Core code renders no visual design; every
  primitive is unstyled or takes class names. The test interface (`src/examples`) is plain on
  purpose and is deleted per project.
- **One source of truth per concern.** Customer settings → `site.config.ts`; URLs and page
  metadata → `src/routes.ts`; form fields → form specs in `src/forms.ts`; `<head>` tags → one
  builder used by both prerendering and the browser.
- **Safe by default.** Demo mode is the default. A demo can never send, store or track anything,
  and production mode alone activates no service.
- **Static hosting first.** Every route is prerendered to real HTML for GitHub Pages; the browser
  hydrates it.
- **Lightweight.** Optional code (Turnstile, Apps Script transport, analytics provider, GSAP) is
  loaded on demand and removed from builds that cannot use it.

## 2. Ownership of files

| Path | Owner | Notes |
|---|---|---|
| `site.config.ts` | project | All customer settings (public). |
| `src/routes.ts` | project | Route registry (pure data – also read by tests and Node). |
| `src/app/pages.ts` | project | Layout, 404 page and route id → page component. |
| `src/forms.ts` | project | Form specs a backend receives. |
| `src/layout`, `src/pages`, `src/components`, `src/data`, `public/` | project | Create freely; the design lives here. |
| `src/styles/index.css` | project + core | Keep the technical base; add the design system (`@theme`). |
| `tests/site/` | project | Customer-specific tests. |
| `apps-script/Site.js` | project | Backend settings mirroring the form. |
| `src/core/`, `src/config/`, `src/app/App.tsx`, `src/main.tsx`, `src/entry-server.tsx` | starter | Technical primitives. |
| `scripts/`, `tests/starter/`, `apps-script/Code.js`, `.github/workflows/` | starter | Tooling, generic tests, backend, CI. |
| `src/examples/`, `tests/site/example.spec.ts` | starter | Test interface – delete in projects. |

## 3. Technology

| Package | Version (locked) | Why |
|---|---|---|
| react, react-dom | 19.3 | Master Prompt stack; `react-dom/static` prerendering waits for lazy routes. |
| react-router | 7.18 | Same version as the newest projects; imported from `react-router` (not `-dom`) so the code is ready for v8. |
| vite | 8.4 | Build and dev server; config also runs the SSR build. |
| typescript | 6.0 | `erasableSyntaxOnly` so Node can import `site.config.ts` directly. |
| tailwindcss (+ @tailwindcss/vite) | 4.3 | Utility CSS; the starter ships no theme. |
| gsap | 3.15 | Mandated animation library; loaded only through `loadGsap()`. |
| @playwright/test, @axe-core/playwright | 1.65 / 4.14 | Browser tests and automated WCAG checks. |
| vitest | 5.1 | Fast unit tests (Node environment). |
| eslint, typescript-eslint, eslint-plugin-react-hooks | 10 / 8.74 / 7.1 | Includes the React Compiler rules. |
| sharp | 0.35.5 (exact) | Image pipeline; native binary pinned. |

Node ≥ 24 is required (type stripping for `site.config.ts` in scripts). Lucide is not
preinstalled: `npm i lucide-react` when a design uses it. `package-lock.json` is committed;
projects install with `npm ci`.

## 4. Configuration layers

| Layer | Where | Examples | Visibility |
|---|---|---|---|
| Public site configuration | `site.config.ts` | name, package, mode, locales, repository, production URL, verified business facts, SEO defaults, selected add-ons | committed + bundled |
| Build-time resolution | `src/config/build.ts` → `vite.config.ts` `define` | `__SITE_MODE__`, `__SITE_URL__`, base path, CNAME | compile-time constants |
| Environment variables | `.env` (local, ignored) or GitHub repository **variables** | `SITE_MODE`, `SITE_URL`, `BASE_PATH`, `OUT_DIR`; production-only `FORM_ENDPOINT`, `TURNSTILE_SITE_KEY`, `ANALYTICS_ID` | public once built |
| Server-side secrets | the backend only | Turnstile secret + recipient (Apps Script Script properties), Cloudflare API token (user environment, never a project), booking/payment credentials (booking platform / provider) | never in this repository |

`resolveBuild(env)` derives: mode (env `SITE_MODE` overrides the config), base path (demo:
`/<repository>/`; production: the path of `productionUrl`), the absolute site URL (demo:
`https://<owner>.github.io/<repository>/` or `SITE_URL`), and the CNAME (production custom
domain). **Demo builds drop every integration value**, so they can never reach a real service.
Production mode throws without an authorised `productionUrl`.

The app never reads `import.meta.env.VITE_*`; it reads the `define` constants. Comparing them
directly (`__SITE_MODE__ !== 'production'`) lets the bundler remove production-only code from
demo builds (verified: a demo build contains no Apps Script chunk).

## 5. Build pipeline (`npm run build`)

1. `tsc -b` – type check (app + Node configs).
2. `scripts/build.mjs`:
   - client build with `vite.config.ts` → `dist/`
   - SSR build of `src/entry-server.tsx` with the **same** config → `.ssr/` (removed afterwards),
     so the prerendered HTML uses exactly the client's mode and constants
   - `scripts/prerender.mjs` renders every route with `prerenderToNodeStream` (waits for
     `React.lazy`) and writes:

| URL | File |
|---|---|
| `/` | `index.html` |
| `/palvelut` | `palvelut.html` (GitHub Pages serves extensionless URLs from `.html`) and `palvelut/index.html` |
| any unknown URL | `404.html` (HTTP 404; the app hydrates the 404 page) |
| – | `robots.txt`, `.nojekyll`; production also `sitemap.xml` and `CNAME` (custom domain) |

`index.html` contains three markers (`<!--head:start-->…<!--head:end-->`, `<!--app-->`,
`<html lang>`) that the prerender replaces, plus a tiny boot script (§12).

Windows: a lower-case drive letter in the cwd (VS Code's default `c:\`) loads two copies of
React/Vitest. `vite.config.ts` and `scripts/build.mjs` normalise the cwd; `npm test` runs Vitest
through `scripts/vitest.mjs` for the same reason.

## 6. Routing

### Route registry (`src/routes.ts`)

`defineRoutes([...], site)` validates the registry at build/test time (unique ids and paths,
lowercase paths without trailing slash, locale prefixes, one home per locale, home first in the
navigation and labelled "Etusivu" in Finnish, exactly one `kind: 'notFound'` route, unique
indexable titles). A `RouteDef` holds: `id`, `path`, `locale`, `translationKey`, `title`,
`description`, `nav`, `sections`, `indexable`, `ogImage`, `breadcrumbLabel`, `jsonLd`, `preload`.

| Package | Registry |
|---|---|
| Hermes | `/` with `sections: [{ id, label, nav: true }]` (+ legal/technical routes if needed) + 404 |
| Apollo | one route per page; nested paths (`/palvelut/x`) get breadcrumbs automatically |
| Zeus multilingual | the same pages under `/en/...` with `locale: 'en'` and a shared `translationKey` |

The registry is also loaded by Playwright and Node, so it and everything it imports must stay
free of build constants: use `core/routing/routes`, `core/seo/jsonld` and `core/urls`, never
`core/runtime` (enforced by `registry-purity.test.ts`).

`src/app/App.tsx` maps page routes to components from `src/app/pages.ts` inside the project's
`Layout` (an `<Outlet />`), with a catch-all 404. Matching is case-sensitive like GitHub Pages,
so a wrong-case URL renders the 404 page on the client too (no hydration mismatch).

### Primitives (`src/core/routing`)

| Primitive | Use |
|---|---|
| `useMainNav()` | Navigation items of the current locale – home first, then pages, each followed by its `nav` sections |
| `NavItemLink`, `PageLink`, `SectionLink`, `HomeLink` | Unstyled links carrying the behaviour and test hooks; `PageLink` sets `aria-current="page"` (also on subpages); `HomeLink` adds "<name> – etusivulle" only for logos without text (Label in Name) |
| `useDisclosure()` | Mobile menu state: closes on navigation and Escape (focus returns to the button) |
| `useStickyHeaderOffset(ref)` | Keeps `--header-offset` = header height → `scroll-padding-top` |
| `useCurrentRoute()`, `useLocale()`, `useStrings()`, `useAlternateLocales()` | Route-aware data, language switcher |

### Scroll behaviour (`ScrollManager`)

| Navigation | Result |
|---|---|
| Menu/link to another page | opens instantly at the top – no visible scrolling, curtains or overlays |
| Same page, no hash (logo, "Etusivu" on the home page) | back to the top (smooth unless reduced motion) |
| `#section` on the same page | smooth scroll below the sticky header, focus moves to the section |
| `#section` from another page | instant jump to the section |
| Back / forward | restores the saved position of that history entry (memory only) |
| First load with `#section` | browser jumps natively; re-aligned after hydration |

The decision for each navigation is the pure function `planScroll` (`scroll-plan.ts`, unit-tested).
ScrollTrigger positions are refreshed only after a **page change**: `ScrollTrigger.refresh()` saves
and restores the scroll position and would cancel a smooth same-page scroll.

Any in-app navigation ends the homepage intro. `RouteAnnouncer` moves focus to `<main>` and
announces the new page title after each page change. In-page links must be router links
(`SectionLink`); a plain `<a href="#x">` would be treated as a browser POP navigation.

## 7. SEO

`buildHead()` (`src/core/seo/head.ts`) produces every tag; `prerender.mjs` serialises it and
`HeadManager` re-applies it on client navigation (tags carry `data-head`).

| | Demo | Production |
|---|---|---|
| robots | `noindex, nofollow` everywhere | `index, follow`; `noindex, follow` for 404 and `indexable: false` |
| canonical / hreflang | none (a demo never claims a URL) | absolute URLs on `productionUrl`; hreflang + `x-default` for translated pages |
| sitemap.xml | none | indexable pages (with `xhtml:link` alternates when multilingual) |
| robots.txt | `Allow: /` so crawlers can read `noindex` | `Allow: /` + `Sitemap:` |
| Open Graph | title, description, url, locale (+ alternates), image when configured | same |

Structured data: `businessJsonLd` on home pages **only when `business.legalName` is set** and
only with non-empty verified fields (no ratings or reviews); `BreadcrumbList` on subpages;
`route.jsonLd` for page data (`serviceJsonLd`, `faqJsonLd` helpers). `check-dist` validates the
output (one `<h1>`, unique titles/descriptions, JSON-LD parses, links and assets resolve with the
exact letter case, `target=_blank` has `rel=noopener`, mode rules).

## 8. Forms

| Piece | File |
|---|---|
| Field/form types (`FieldSpec`: name, label, type, required, min/maxLength, options, autoComplete, `showWhen`) | `core/forms/types.ts` |
| Validation (patterns identical to `Code.js`), visible payload | `core/forms/validate.ts` |
| `useForm(spec)` – values, errors, focus, honeypot, timing, duplicate-submit guard, props getters | `core/forms/useForm.ts` |
| `ErrorSummary`, `FieldError`, `FormStatusMessage`, `Honeypot` (unstyled) | `core/forms/components.tsx` |
| Transports: demo / disabled / Apps Script (lazy) | `core/forms/transport.ts`, `apps-script.ts`, `turnstile.ts` |
| Hermes preset `contactForm(locale)` | `core/forms/presets.ts` |

Behaviour: validation on submit; the error summary (`role="alert"`) receives focus and links to
the fields; each invalid control gets `aria-invalid` + `aria-describedby`; input is preserved;
fixing a field clears its error; conditional fields are validated and sent only while shown;
the submit button is disabled until hydration and while sending; the result
(`role="status"`) receives focus. `form_start` loads the invisible Turnstile script in production; the hidden widget
runs its check on submit and every token is used once.

Delivery: demo → "Demoversio – viestiä ei lähetetty." (nothing leaves the browser);
production → Apps Script when `FORM_ENDPOINT` and `TURNSTILE_SITE_KEY` are set (POST
`text/plain` JSON with `token`, `website`, `elapsed`, `page`, `form`; only `{ ok: true }` is
success; timeouts and error codes map to Finnish/English messages), otherwise "not in use".

Backend: `apps-script/Code.js` (shared, tested in a sandbox) + `Site.js` (fields). The sync
test fails when `Site.js` drifts from `forms[SITE.formId]`. One deployment serves one form.

Apollo/Zeus forms are designed per customer; `src/examples/multipage/inquiry-form.ts` shows the
pattern (service selection + conditional field).

## 9. Optional integrations (Zeus)

| Add-on | In the starter | Activation |
|---|---|---|
| Analytics | `track(event, params)` everywhere (safe no-op), `PageViewTracker` (one page_view per history entry), consent store `useConsent`/`setConsent`, GA4 provider loaded on demand, PII sanitiser | production + `integrations.analytics.selected` + `ANALYTICS_ID` + visitor consent. The consent UI is designed per project. |
| Booking | `bookingStatus` (`off`/`demo`/`live`), `bookingUrl()` | Uses the separate **Hades Design booking platform** (installed on the computer where Hades Design maintains it – currently the owner's desktop; no directory is hardcoded). Never build an engine, database, auth or dashboard here; demonstrations also come from the platform. If the platform is unavailable when booking is requested, report the missing dependency and keep booking inactive (`Zeus.md` §4). |
| Payments | `paymentsStatus` | Server-side via the booking platform / provider (hosted checkout). No keys or prices are trusted in the browser. |
| Languages | locale routes, `Localized<T>`, `LOCALE_META`, `strings` (fi, en), hreflang, sitemap alternates, `<html lang>` per page | `site.locales` + routes. Add a locale: extend `LocaleCode`, `LOCALE_META`, `strings`. A single `404.html` serves all languages (default language). |

`verify-deploy` blocks selected add-ons on non-Zeus packages.

## 10. Performance and media

- `npm run images` (`images.config.mjs`): WebP at the requested widths (never upscaled), one
  JPEG fallback, manifest with intrinsic sizes. `<ResponsiveImage name alt sizes priority>`
  renders `<picture>` with width/height (no CLS); `priority` for the LCP image, lazy for the
  rest. No route `preload` for a `<ResponsiveImage priority>`: the page is prerendered, so its
  `<img fetchpriority="high">` is already in the HTML and the browser's preload scanner starts it
  at once – a preload gains only milliseconds, and if its `imagesrcset`/`imagesizes` ever drift
  from the `<picture>` the image downloads twice. Use a route `preload` only for an LCP image the
  HTML does not contain: a CSS `background-image` or an image added by JavaScript after hydration. `asset(path)` resolves `public/` files under the
  base path.
- **Speed rules** (learned from Lighthouse runs on real projects; `check-dist` enforces what it
  can, so demos need no speed-test round). They cost nothing visually; design quality comes
  first, so blur on bars, animated masks, clip-paths, filters and colours are allowed:
  - `<ResponsiveImage fill>` fills a sized frame (`relative aspect-[…] overflow-hidden`);
    below-the-fold photos use the browser's normal lazy loading.
  - `sizes` describes the frame, not the viewport: on phones `calc(100vw - 2 × page padding)`.
    `100vw` on a 412 px phone at DPR 1.75 picks the next larger file. Budget: phone LCP image
    ≤ 110 kB.
  - One `priority` image per page.
  - Scroll reveals: read positions only from `IntersectionObserver` entries, never
    `getBoundingClientRect()` per element at start-up (layout thrashing).
  - A logo repeated on every page (footer): `<img src="….svg">`, cached once, not inline SVG.
  - Hydration runs inside `startTransition` (`main.tsx`): short slices instead of one long task.
  - JS size is rarely the problem (react-dom is ~200 kB of a typical ~450 kB bundle); rendering
    and raster work are.
- Fonts: install `@fontsource-variable/*`, import in `main.tsx`, preload the above-the-fold
  faces with `site.performance.preloadFonts` (regexes for `dist/assets` file names).
- Route-level code splitting: `React.lazy` + `<Suspense>` works with prerendering and
  hydration (the example contact page proves it). Hash links into a lazy page need the section
  rendered; keep such pages eager.
- GSAP: `useGsapEffect(setup, deps, scope)` loads GSAP + ScrollTrigger in a separate chunk,
  skips with reduced motion, reverts on unmount; ScrollTrigger refreshes after a page change
  (never during a same-page smooth scroll).
- `ClickToLoadEmbed` loads third-party iframes (Google Maps) only on request.

## 11. Accessibility

Built in: one `<main>` (`Main`), skip link (first focusable), visible `:focus-visible`
outline, pointer cursor on every enabled interactive element (base style; disabled controls
`not-allowed`; Master Prompt §15), reduced-motion CSS, accessible route changes, document language per page, accessible
form errors, `ExternalLink` announces new tabs, menus close on Escape. Tested with axe-core
(WCAG 2.2 AA tags) on every route, plus keyboard checks. **Automated checks do not make a site
accessible**: every design needs its own manual review (contrast in all states, focus visibility,
reading order, zoom, motion). Use ARIA only where native HTML cannot express the meaning.

## 12. Boot script and intro

The inline script in `index.html` adds `html.js` (JavaScript available) and, on a fresh load of a
home page without reduced motion, `html.intro`. Nothing is stored, so the intro plays on every
load and refresh; in-app navigation removes it (`endIntro()`), so it never replays internally.
A failsafe removes both classes if the app has not booted within 4 s. The intro animation itself
is designed per customer and must never hide the H1/primary CTA or block interaction.

Animate decorative layers with `transform`, `clip-path` and colour, not by fading text in: a text
element at partial opacity fails the contrast check while it fades (the generic axe test waits up
to 2.5 s for `html.intro` to clear, but keep every frame readable anyway). Call `endIntro()` when the
moment has finished (`npm run review:shots` reports an intro class that is never removed).

## 12a. Brand, photo and review tools (development only)

| Command | Use |
|---|---|
| `brand:colors` | Exact logo colours from a raster (Prompt §4: measure, never estimate) |
| `brand:trace` | Raster logo → SVG by tracing the authentic artwork (Prompt §5); compare the preview with the original |
| `brand:assets` | Favicon from the logo mark, branded share image |
| `photos:grid` / `photos:prepare` | Read plate coordinates, then blur them while copying to `source-assets/original/` (`photos.config.mjs`) |
| `review:shots` | Images for the visual, brand recognition and viewport reviews (Prompt §17, §18) |

They use sharp and Playwright's Chromium on the developer machine only; nothing of them reaches the
website bundle. `brand:trace` also needs potrace (GPL-2.0), installed on demand with
`npm i --no-save potrace@2.1.8` and deliberately not listed in `package.json`: its image library has
npm-audit advisories that would appear as Dependabot alerts in every customer repository. Output that is only for inspection goes to the system temp folder.

## 13. Security and privacy

- No secrets in the repository or bundle; demo builds drop integration values.
- `check-secrets` scans repository files and `dist/` (private keys, provider/GitHub/AWS/Slack
  tokens, service-role JWTs, secret-looking assignments, `VITE_*SECRET*`, committed `.env`,
  `.clasprc.json`, key files). Allow-list a public value only with `check-secrets: allow`.
- Forms: client validation + server re-validation, honeypot, minimum fill time, server-side
  Turnstile (success, action, hostname – no score), rate limits, HTML-escaped email,
  spreadsheet formula guard.
- Privacy notice (`core/privacy`): mandatory route `privacy` (id or translationKey) rendered with
  `<PrivacyNotice forms={…}>`, linked by `<PrivacyLink>` in every footer. The text is generated
  from `site.config.ts` (business, privacy) and the build's real form delivery, analytics and
  embeds, so a demo says the form sends nothing and a live site names Google Apps Script and
  Cloudflare Turnstile (with the Turnstile Privacy Addendum, required for invisible mode).
  `verify-deploy` blocks builds without the notice, without the footer links or with a form the
  notice does not describe.
- External links use `rel="noopener noreferrer"` (checked). No cookies, storage or third-party
  requests by default (tested). Analytics needs consent; event parameters are sanitised.

## 14. Test architecture

| Suite | Where | Runs |
|---|---|---|
| Unit | `src/**/*.test.ts`, `scripts/*.test.mjs`, `apps-script/*.test.ts` | `npm test` |
| Generic browser | `tests/starter/*.spec.ts` | `npm run test:e2e` – projects `desktop`, `mobile`, `production-preview` |
| Customer-specific | `tests/site/*.spec.ts` | same command |

`tests/starter/cursor.spec.ts` checks the pointer-cursor requirement on every page. Keep the base
style (or an equivalent) in the design; fix what the test reports rather than weakening it.

`tests/starter/responsive.spec.ts` checks for horizontal overflow on every page at 360, 390, 768,
1024 and 1440 px, one test per width. Its time limit scales with the page count
(`src/config/e2e-timeouts.ts`: 10 s + 4 s per page, 30 s – 5 min), and every page visit has its own
15 s limit, so a hanging page fails at once with its path. Do not raise the global timeout for it;
a site that reaches the 5-minute maximum (over ~70 pages) should split its pages over several tests.

The **production-preview** project (demo projects only) builds the same project in production
mode on the fly (`.e2e/production`, no service configured) and checks indexing, canonical,
sitemap, absence of the demo notice, and that the form is disabled with no external requests.

Generic tests discover routes from `src/routes.ts` and rely on this markup contract – keep these
attributes when designing:

| Hook | Element |
|---|---|
| `data-home-link` | logo / home link (`HomeLink`) |
| `data-nav="main"`, `data-nav="mobile"` | the main navigation (desktop) and the mobile menu |
| `data-nav-link` | main navigation links (`NavItemLink`/`PageLink`/`SectionLink`) |
| `data-menu-button` | mobile menu toggle (`useDisclosure().buttonProps`) |
| `data-demo-notice` | footer "Konseptidemo" (`DemoNotice`) |
| `form[data-form]`, `[data-field]`, `[data-error-summary]`, `[data-form-status]` | forms (`useForm` + components) |
| `#main`, single `<header>`, `<footer>` | landmarks |

## 15. Key decisions

1. **Prerendered static HTML** instead of an SPA 404 redirect: real HTTP 200/404, metadata per
   page, content without JavaScript.
2. **Production SSR bundle** for prerendering (not the dev server's `ssrLoadModule`): identical
   mode/env to the client bundle.
3. **`route.html` + `route/index.html`**: no redirect hop for links without a trailing slash.
4. **No canonical in demo builds**: a speculative demo must not claim any URL.
5. **Compile-time mode constants** so demo bundles physically cannot contain production
   delivery code.
6. **Data-attribute test contract** instead of text selectors: tests survive every redesign.
7. **Deployment is opt-in per repository** (`DEPLOY_ENABLED`) and gated by `verify:deploy`.

## 16. Removing the test interface (per project)

1. Build the layout (header with `HomeLink`, `useMainNav` + `NavItemLink`, `useDisclosure` for
   mobile, `useStickyHeaderOffset`; `SkipLink`, `Main`, footer with `DemoNotice`) and pages.
2. Replace the registry in `src/routes.ts`, the wiring in `src/app/pages.ts` and `src/forms.ts`.
3. Delete `src/examples/` and `tests/site/example.spec.ts`; write `tests/site/*.spec.ts`.
4. `npm run validate` – the generic suite must stay green.
