/**
 * Photos to prepare (npm run photos:prepare): copies the chosen raw photos from the git-ignored
 * source-assets/facebook-raw/ (or any folder) to source-assets/original/ with descriptive names,
 * blurring licence plates and other personal data first (Prompt.md §2 and §8).
 *
 * Find the regions with `npm run photos:grid -- <raw photo> …`: it writes previews with a pixel grid.
 * Each region is [x0, y0, x1, y1] in the source photo's pixels; give the whole plate some margin.
 *
 * Example:
 *   photos: [
 *     { from: 'yritys-fb-012.jpg', to: 'facebook/pakettiauto-halli.jpg', blur: [[920, 1370, 1220, 1515]] },
 *     { from: 'yritys-fb-031.jpg', to: 'facebook/sisatila.jpg' },
 *   ]
 */
export default {
  from: 'source-assets/facebook-raw',
  to: 'source-assets/original',
  photos: [],
}
