# TALOS-ready content layer

Every Starter site can be kept up to date by TALOS, Hades Design's service that publishes facts
from the client's Facebook Page. Nothing happens until a client subscribes: TALOS acts on a site only
when it has a TALOS client file **and** the TALOS GitHub App is installed on its repository.

## Principle

- **Facts go in records, marketing copy stays in TSX.** Facts include opening hours, contact details,
  prices, services, events, seasonal programmes, notices, team and references.
- **The designer owns the design.** Blocks ship unstyled and semantic. Style them with the project's
  tokens and classes, or replace any block with a bespoke component that takes the same data.
- **Never repeat a managed fact by hand.** Phone numbers and addresses come from
  `src/content/business.json` (through `site.business`), never from copy in TSX.

## Files

| Path | What it is |
| --- | --- |
| `src/content/talos.json` | The contract: managed sections, their lifecycle, record file, pages and template. Empty by default |
| `src/content/business.json` | Business facts (legal name, business ID, phone, email, address), spread into `site.config.ts` |
| `src/content/<section>.json` | One record per managed section, written by TALOS |
| `src/core/content/` | Types, limits, validation, `resolveTemplate`, `ContentZone` |
| `src/blocks/index.tsx` | Nine default blocks: text, imageText, cardGrid, gallery, schedule, priceList, eventList, infoBox, cta |
| `scripts/lib/content-version.mjs` | Writes `dist/content-version.txt`, which TALOS uses to verify a deploy |
| `tests/starter/blocks.spec.ts` | Extreme-content tests: minimum and maximum data, overflow and axe, desktop and mobile |

## Adding a managed section

1. Create the record, for example `src/content/theatre.json`, in the shape of its lifecycle:
   - list and temporary: `{ "items": [{ "id": "…", … }] }`
   - period: `{ "period": "2027", … }`
   - singleton: `{ "current": { … }, "scheduled": [] }`
2. Declare it in `src/content/talos.json`:

   ```json
   { "id": "theatre", "lifecycle": "period", "record": "src/content/theatre.json",
     "pages": ["/kesateatteri"], "description": "Summer theatre season",
     "template": [{ "block": "text", "from": "intro" }, { "block": "schedule", "from": "showtimes" }] }
   ```

3. Render it:
   - `<ContentZone record={theatre} template={section.template} level={2} />`
   - or a bespoke component that reads the record.
4. `npm test` validates the record against its template, and an invalid record fails CI and deploy.
   Run `npm run build` and then `npx playwright test tests/starter/blocks.spec.ts` after styling blocks.

## Template rules

- A field without data drops its block.
- A list field renders as many items as it holds, within the block's limits.
- `"field[]"` renders one block per array item, for example `notices[]` with `infoBox`.
- Items with `validFrom` and `validUntil` are hidden outside those dates at build time. TALOS also
  removes expired items daily.
- Call-to-action links must be site-internal paths or start with a prefix in `allowedLinks`.

## Block limits

These are defined in `src/core/content/limits.ts`, and TALOS enforces the same ones:

| Block | Limits |
| --- | --- |
| text | Heading 80 characters, up to 6 paragraphs of 600 |
| imageText | As text, plus an image at least 800 px wide with alt text |
| cardGrid | 1–12 cards |
| gallery | Any number of images, newest first; no image twice. 1000 is a safeguard against abnormal storage growth, not a design limit |
| schedule | 1–60 rows |
| priceList | 1–30 rows, each price with a currency |
| eventList | 1–50 events |
| infoBox | Heading 80, text 300, tone `info` or `warning` |
| cta | Label 40 |

Design every managed section for the whole range: no items to the maximum, and the longest texts.

### Images and galleries

- A content image is `{ src, thumb?, alt, width, height }`. TALOS writes a WebP at most 2000 px wide
  and a 640 px `thumb` beside it, under `public/media/talos/`. Blocks load images lazily, under the
  site's base path, and offer the thumbnail through `srcset`, so a grid never downloads full-size
  photos.
- A gallery holds its images newest first: TALOS adds new photos at the top and never deletes one.
  The default gallery block shows the first 12 and puts the rest behind a native "show more"
  (`<details>`, no JavaScript; `ContentZone`'s `moreLabel`). Images behind it load only when opened.
  Each image links to its full size.
- TALOS recognises the same photo posted again (re-encoded, resized or slightly cropped) by a
  perceptual hash in its file name, and leaves it out. The validation also rejects the same `src`
  twice in one gallery.
- A project gallery design replaces the block like any other (`ContentZone`'s `blocks`): it receives
  the same newest-first list and may page, filter or lay it out as the site's design needs.
