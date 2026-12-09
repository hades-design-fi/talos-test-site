import type { CSSProperties } from 'react'
import manifest from '../../data/images.generated.json'
import { asset } from '../runtime'

/**
 * Responsive image from the image pipeline (npm run images → images.config.mjs):
 * WebP srcset + one JPEG fallback, intrinsic width/height to prevent layout shift.
 *
 *  - priority: the LCP image (hero) – eager, fetchpriority high, synchronous decoding. One per
 *    page. No RouteDef.preload needed: the prerendered HTML already contains this <img>, so the
 *    browser finds it at once (docs/TECHNICAL_ARCHITECTURE.md §10).
 *  - everything else lazy-loads.
 *  - fill: the picture fills its frame (`absolute inset-0`); give the frame a size, e.g.
 *    `<div className="relative aspect-[4/3] overflow-hidden">`, and the image
 *    `imgClassName="h-full w-full object-cover"`.
 *  - sizes: the width of the FRAME, not the viewport – on phones usually
 *    `calc(100vw - 2 × page padding)`. "100vw" on a 412 px phone at DPR 1.75 asks for 721 px
 *    and picks the next larger file (e.g. 960w instead of 720w: ~60 % more bytes).
 *    check-dist warns when the phone LCP image exceeds 110 kB.
 *  - alt is required: describe the content, or pass "" for purely decorative images.
 */
export interface ImageEntry {
  width: number
  height: number
  widths: number[]
  fallback: number
}

const images = manifest as Record<string, ImageEntry>
export type ImageName = keyof typeof manifest

export function srcSetFor(name: string): string {
  const image = images[name]
  return image ? image.widths.map((w) => `${asset(`images/${name}-${w}.webp`)} ${w}w`).join(', ') : ''
}

interface Props {
  name: ImageName
  alt: string
  sizes: string
  priority?: boolean
  /** Fill the positioned, sized parent frame (absolute inset-0). */
  fill?: boolean
  className?: string
  imgClassName?: string
  style?: CSSProperties
  imgStyle?: CSSProperties
}

export function ResponsiveImage({ name, alt, sizes, priority, fill, className, imgClassName, style, imgStyle }: Props) {
  const image = images[name as string]
  if (!image) throw new Error(`Unknown image "${String(name)}" – run npm run images`)
  return (
    <picture className={[fill && 'absolute inset-0', className].filter(Boolean).join(' ') || undefined} style={style}>
      <source type="image/webp" srcSet={srcSetFor(name as string)} sizes={sizes} />
      <img
        src={asset(`images/${String(name)}-${image.fallback}.jpg`)}
        alt={alt}
        width={image.width}
        height={image.height}
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
        fetchPriority={priority ? 'high' : undefined}
        className={imgClassName}
        style={imgStyle}
      />
    </picture>
  )
}
