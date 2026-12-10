import { defaultBlocks, type BlockComponents } from '../../blocks'
import { isActive, readField } from './limits'
import type { BlockName, TemplateEntry } from './types'

/** One block to render: its name and data, after dropping empty fields and inactive items. */
export interface ResolvedBlock {
  block: BlockName
  data: unknown
  key: string
}

/**
 * Applies a template to a record (docs/TALOS.md): a field without data drops its block, list fields
 * render as many items as they hold, "field[]" repeats the block, and items outside their
 * validFrom/validUntil dates are hidden. Pure, so it is unit-tested without a browser.
 */
export function resolveTemplate(record: Record<string, unknown>, template: readonly TemplateEntry[], today: string): ResolvedBlock[] {
  const blocks: ResolvedBlock[] = []
  const active = (value: unknown): boolean => !(value && typeof value === 'object' && !Array.isArray(value)) || isActive(value as { validFrom?: string; validUntil?: string }, today)
  template.forEach((entry, index) => {
    const value = readField(record, entry.from)
    if (value === undefined || value === null) return
    if (entry.from.endsWith('[]')) {
      const items = (Array.isArray(value) ? value : [value]).filter(active)
      items.forEach((item, i) => blocks.push({ block: entry.block, data: item, key: `${index}-${i}` }))
      return
    }
    const data = Array.isArray(value) ? value.filter(active) : value
    if (Array.isArray(data) && data.length === 0) return
    if (!Array.isArray(data) && !active(data)) return
    blocks.push({ block: entry.block, data, key: String(index) })
  })
  return blocks
}

export interface ContentZoneProps {
  record: Record<string, unknown>
  template: readonly TemplateEntry[]
  /** Heading level of the blocks' own headings (default 2). */
  level?: 2 | 3 | 4
  /** Replace any default block with a project component that takes the same data. */
  blocks?: Partial<BlockComponents>
  cancelledLabel?: string
  /** Label of the gallery's "show more" control. */
  moreLabel?: string
  /** Pass BASE_PATH (core/runtime) so internal links and images work under a demo base path. Default "/". */
  basePath?: string
  /** ISO date used to hide expired items; defaults to the build date (pages are prerendered). */
  today?: string
}

/** Renders a TALOS-managed section from its record and template. */
export function ContentZone({ record, template, level = 2, blocks, cancelledLabel = 'Peruttu', moreLabel = 'Näytä lisää kuvia', basePath = '/', today = new Date().toISOString().slice(0, 10) }: ContentZoneProps) {
  const components = { ...defaultBlocks, ...blocks }
  return (
    <>
      {resolveTemplate(record, template, today).map(({ block, data, key }) => {
        const Component = components[block] as (props: { data: unknown; level: 2 | 3 | 4; cancelledLabel: string; basePath: string; moreLabel: string }) => React.ReactNode
        return <Component key={key} data={data} level={level} cancelledLabel={cancelledLabel} basePath={basePath} moreLabel={moreLabel} />
      })}
    </>
  )
}
