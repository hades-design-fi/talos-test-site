/**
 * Brand on the small things (npm run brand:assets) – Prompt.md §4: favicon from the logo mark and an
 * Open Graph share image that shows the logo.
 *
 *   npm run brand:assets -- --logo public/brand/logo.svg --bg <#hex> [--mark 0,0,868,732]
 *                           [--photo source-assets/original/hero.jpg] [--title "Palvelu Paikkakunnalla"]
 *                           [--text <#hex>] [--accent <#hex>]
 *
 *   --logo    the logo as SVG (e.g. from npm run brand:trace)
 *   --bg      favicon tile and share-image panel colour (a logo colour)
 *   --mark    the part of the logo's viewBox used for the favicon (x,y,width,height), e.g. the symbol
 *             or the first letters of a wide wordmark; default the whole logo
 *   --photo   a company photo for the right side of the share image (default: logo only)
 *   --title   one line of text under the logo in the share image (system sans-serif)
 *
 * Writes public/favicon.svg and public/og.jpg. Then set site.config.ts → seo.ogImage = 'og.jpg' (+ alt)
 * and <meta name="theme-color"> in index.html to the main logo colour. The share image is a solid,
 * brand-coloured default; design a custom one when the project calls for it.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import sharp from 'sharp'
import { isMain } from './lib/is-main.mjs'

/** viewBox and inner markup of an SVG document. */
export function svgParts(svg) {
  const vb = /viewBox="([^"]+)"/.exec(svg)?.[1]
  if (!vb) throw new Error('The logo SVG needs a viewBox')
  const [x, y, w, h] = vb.trim().split(/[\s,]+/).map(Number)
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')
  return { box: { x, y, w, h }, inner }
}

/** The logo (or a part of it) placed into a box, clipped to that part. */
export function placeLogo(svg, { left, top, width, height, mark, id = 'm' }) {
  const { box, inner } = svgParts(svg)
  const m = mark ?? box
  const s = Math.min(width / m.w, height / m.h)
  const tx = left + (width - m.w * s) / 2 - m.x * s
  const ty = top + (height - m.h * s) / 2 - m.y * s
  return `<defs><clipPath id="${id}"><rect x="${m.x}" y="${m.y}" width="${m.w}" height="${m.h}"/></clipPath></defs><g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${s.toFixed(5)})" clip-path="url(#${id})">${inner}</g>`
}

export function faviconSvg(svg, { bg, mark }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="${bg}"/>${placeLogo(svg, { left: 6, top: 10, width: 52, height: 44, mark })}</svg>\n`
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export async function brandAssets({ logo, bg, mark, photo, title, text = '#ffffff', accent }) {
  const svg = readFileSync(logo, 'utf8')
  writeFileSync('public/favicon.svg', faviconSvg(svg, { bg, mark }))
  const W = 1200
  const H = 630
  const panel = photo ? 560 : W
  const overlay = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect width="${panel}" height="${H}" fill="${bg}"/>
  ${accent && photo ? `<rect x="${panel}" width="14" height="${H}" fill="${accent}"/>` : ''}
  ${placeLogo(svg, { left: 60, top: title ? 150 : 200, width: panel - 120, height: 200, id: 'og' })}
  ${title ? `<text x="${panel / 2}" y="440" text-anchor="middle" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-weight="700" font-size="36" fill="${text}">${esc(title)}</text>` : ''}
</svg>`
  const layers = []
  if (photo) layers.push({ input: await sharp(photo).resize(W - panel, H, { fit: 'cover', position: 'attention' }).toBuffer(), left: panel, top: 0 })
  layers.push({ input: Buffer.from(overlay), left: 0, top: 0 })
  await sharp({ create: { width: W, height: H, channels: 3, background: bg } }).composite(layers).jpeg({ quality: 86, mozjpeg: true }).toFile('public/og.jpg')
  return ['public/favicon.svg', 'public/og.jpg']
}

if (isMain(import.meta.url)) {
  const { values } = parseArgs({
    options: { logo: { type: 'string' }, bg: { type: 'string' }, mark: { type: 'string' }, photo: { type: 'string' }, title: { type: 'string' }, text: { type: 'string' }, accent: { type: 'string' } },
  })
  if (!values.logo || !values.bg) {
    console.error('Usage: npm run brand:assets -- --logo public/brand/logo.svg --bg <#hex> [--mark x,y,w,h] [--photo <jpg>] [--title "…"]')
    process.exit(1)
  }
  const mark = values.mark ? Object.fromEntries(['x', 'y', 'w', 'h'].map((k, i) => [k, Number(values.mark.split(',')[i])])) : undefined
  const files = await brandAssets({ ...values, mark })
  console.log(`Written: ${files.join(', ')}\nSet site.config.ts → seo.ogImage: 'og.jpg' and seo.ogImageAlt, and the theme-color meta in index.html. Check both images visually.`)
}
