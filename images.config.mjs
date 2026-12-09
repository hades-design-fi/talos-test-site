/**
 * Image pipeline configuration (npm run images → scripts/process-images.mjs).
 *
 * List every photo the site uses. Each entry produces responsive WebP files
 * (public/images/<name>-<width>.webp), one JPEG fallback and an entry in
 * src/data/images.generated.json (intrinsic size for width/height → no layout shift).
 * Render them with <ResponsiveImage name="…" alt="…" sizes="…" /> (src/core/media).
 *
 * Follow the Master Prompt image policy: authentic company photos first, licensed stock as a
 * documented fallback (docs/ASSET_PROVENANCE.md, docs/IMAGE_REPLACEMENT_LIST.md), never AI photos.
 *
 * Example:
 *   images: {
 *     hero: { file: 'source-assets/original/hero.jpg', widths: [480, 720, 960, 1280, 1600] },
 *     team: { file: 'source-assets/original/team.jpg', widths: [480, 800, 1200], crop: [0, 0, 1600, 1000] },
 *   }
 */
export default {
  outDir: 'public/images',
  manifest: 'src/data/images.generated.json',
  /** WebP quality: authentic low-resolution photos often deserve a higher value (85+). */
  quality: 80,
  images: {},
}
