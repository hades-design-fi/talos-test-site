/**
 * PROJECT WIRING: which layout and page component render each route of src/routes.ts.
 *
 * STARTER: points to the neutral test interface in src/examples. When the real design starts,
 * build the project's own layout and pages (e.g. src/layout, src/pages, src/components), map
 * them here, and delete src/examples.
 */
import type { ComponentType } from 'react'
import { ExampleLayout, ExampleNotFound, examplePages } from '../examples/pages'

export const Layout: ComponentType = ExampleLayout
export const NotFoundPage: ComponentType = ExampleNotFound
/** Route id → page component (every page route needs one). */
export const pages: Record<string, ComponentType> = examplePages
