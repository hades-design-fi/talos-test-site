# TALOS Testiteatteri (test website)

The single test website of TALOS (TALOS repository, docs/TESTING.md, "The test environment"). It is a
fictional demo, published with noindex at https://hades-design-fi.github.io/talos-test-site/.

- Managed sections: `src/content/talos.json` and records in `src/content/`, rendered by
  `src/talos/TalosSections.tsx`.
- The Starter's neutral test interface was adopted as the site frame (`src/examples` → `src/site`,
  starter-example marker removed). This is deliberate: a test website needs no customer design.
  Never do this on a customer site.

# TALOS Testiteatteri

Hades Design **Hermes** website project, initialised from the Hades Design Technical Starter v2.4.1.
Repository name: `talos-test-site` (create it only when publishing is authorised).

## Before building

1. Read `C:\VERKKOSIVUT\Prompt.md` and `C:\VERKKOSIVUT\Hermes.md`.
2. Research the company; record verified facts in `docs/CONTENT_SOURCES.md`.
3. Create the original design and content: build the layout and pages in `src/`, update
   `src/routes.ts`, `src/app/pages.ts`, `src/forms.ts` and `site.config.ts`, then delete `src/examples`.
4. Keep `docs/PROJECT_STATUS.md` up to date.

Technical reference: `docs/TECHNICAL_ARCHITECTURE.md` and `docs/DEPLOYMENT.md`.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Type check + production build + prerendering |
| `npm run preview` | Serve the build like GitHub Pages |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Browser tests (Playwright, after `npm run build`) |
| `npm run check` / `npm run check:secrets` | Static checks of the build / secret scan |
| `npm run verify:deploy` | Deployment gate (also run by the deploy workflow) |
| `npm run validate` | Everything above in order |
