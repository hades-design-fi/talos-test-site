/**
 * Facebook photo collector – runs inside a facebook.com tab (Claude in Chrome, javascript_tool).
 *
 * Facebook is login-walled for plain fetching and its Content Security Policy blocks requests to
 * localhost, so the photos are collected in the page and saved as ONE bundle file, which
 * `npm run photos:unpack` turns back into image files (scripts/unpack-photo-bundle.mjs).
 *
 *   1. Open the first photo of the company's photo set (the photo viewer with "Seuraava kuva").
 *   2. Run this file once in the tab. It defines `hdPhotoCollector` on the window.
 *   3. hdPhotoCollector.start({ max: 80 })  – returns at once, collects in the background.
 *   4. hdPhotoCollector.status()            – poll until done. Keep the tab visible (take a
 *                                             screenshot now and then) or Chrome throttles it.
 *   5. hdPhotoCollector.download('yritys-facebook-1.fbbundle') – one file to Downloads.
 *   6. npm run photos:unpack -- "C:\Users\<user>\Downloads\yritys-facebook-1.fbbundle"
 *
 * The collector stops at `max`, when the viewer wraps around to a photo it already has, or when
 * there is no next photo. Calling start() again continues from the photo now on screen and keeps
 * what was collected; reset() empties it.
 *
 * Bundle format (version 1), read by scripts/unpack-photo-bundle.mjs:
 *   u32 little-endian N | N bytes of UTF-8 JSON header | the image bytes, in header.files order
 *   header = { format: 'hades-photo-bundle', version: 1, created, page, files: [{ size, type, url,
 *              alt, page, width, height }] }
 */
;(() => {
  const FORMAT = 'hades-photo-bundle'
  const VERSION = 1
  const IMAGE = 'img[data-visualcompletion="media-vc-image"]'
  const NEXT_LABELS = ['Seuraava kuva', 'Next photo']

  if (globalThis.hdPhotoCollector?.status().running) return

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const state = { running: false, error: null, stopReason: null, items: [], seen: new Set() }

  /** Packs collected photos ({ bytes: Uint8Array, ...metadata }) into a bundle Blob. */
  function pack(items, page = globalThis.location?.href ?? '') {
    const files = items.map(({ bytes, ...meta }) => ({ ...meta, size: bytes.byteLength }))
    const header = new TextEncoder().encode(JSON.stringify({ format: FORMAT, version: VERSION, created: new Date().toISOString(), page, files }))
    const length = new Uint8Array(4)
    new DataView(length.buffer).setUint32(0, header.byteLength, true)
    return new Blob([length, header, ...items.map((item) => item.bytes)], { type: 'application/octet-stream' })
  }

  /** The photo shown in the viewer: the largest loaded media image on the page. */
  function currentImage() {
    const images = [...document.querySelectorAll(IMAGE)].filter((img) => img.complete && img.naturalWidth > 0)
    return images.sort((a, b) => b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight)[0] ?? null
  }

  function nextButton() {
    for (const label of NEXT_LABELS) {
      const button = document.querySelector(`[aria-label="${label}"]`)
      if (button) return button
    }
    return null
  }

  const photoKey = (src) => new URL(src).pathname

  async function waitForNewPhoto(previousSrc, timeoutMs) {
    const end = Date.now() + timeoutMs
    while (Date.now() < end) {
      const img = currentImage()
      const src = img && (img.currentSrc || img.src)
      if (src && src !== previousSrc) return true
      await sleep(250)
    }
    return false
  }

  async function run({ max, delayMs }) {
    while (state.items.length < max) {
      const img = currentImage()
      if (!img) throw new Error('No photo viewer image found – open a photo of the photo set first')
      const src = img.currentSrc || img.src
      if (state.seen.has(photoKey(src))) return 'wrapped around to a photo already collected'
      state.seen.add(photoKey(src))

      const response = await fetch(src)
      if (!response.ok) throw new Error(`Fetching the photo failed: HTTP ${response.status}`)
      const blob = await response.blob()
      state.items.push({
        bytes: new Uint8Array(await blob.arrayBuffer()),
        type: blob.type,
        url: src,
        alt: img.alt ?? '',
        page: location.href,
        width: img.naturalWidth,
        height: img.naturalHeight,
      })

      const next = nextButton()
      if (!next) return 'no next photo'
      next.click()
      if (!(await waitForNewPhoto(src, 15000))) return 'the next photo did not load within 15 s'
      await sleep(delayMs)
    }
    return `reached max (${max})`
  }

  function status() {
    const bytes = state.items.reduce((sum, item) => sum + item.bytes.byteLength, 0)
    return { running: state.running, count: state.items.length, megabytes: Math.round(bytes / 1e5) / 10, stopReason: state.stopReason, error: state.error }
  }

  function start({ max = 80, delayMs = 600 } = {}) {
    if (state.running) return status()
    Object.assign(state, { running: true, error: null, stopReason: null })
    run({ max, delayMs })
      .then((reason) => (state.stopReason = reason))
      .catch((error) => (state.error = String(error?.message ?? error)))
      .finally(() => (state.running = false))
    return status()
  }

  function download(filename = 'facebook-photos.fbbundle') {
    if (state.running) throw new Error('Still collecting – wait until status().running is false')
    if (!state.items.length) throw new Error('Nothing collected yet')
    const url = URL.createObjectURL(pack(state.items))
    const a = Object.assign(document.createElement('a'), { href: url, download: filename })
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
    return { filename, ...status() }
  }

  function reset() {
    if (state.running) throw new Error('Still collecting')
    Object.assign(state, { error: null, stopReason: null, items: [], seen: new Set() })
    return status()
  }

  globalThis.hdPhotoCollector = { start, status, download, reset, pack, FORMAT, VERSION }
})()
