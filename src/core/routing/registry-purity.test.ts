/**
 * The route registry (src/routes.ts) is loaded by Playwright and Node as well as by the app, so
 * nothing it imports may depend on the build constants (__SITE_MODE__ …) or import.meta.env.
 * This walks the registry's runtime imports – including the project's own – and fails early.
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'

function runtimeImports(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen
  seen.add(file)
  const source = readFileSync(file, 'utf8')
  for (const m of source.matchAll(/^\s*(import|export)\s+(?!type\b)[^;]*?from\s+['"](\.{1,2}\/[^'"]+)['"]/gm)) {
    const base = path.resolve(path.dirname(file), m[2])
    const target = [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')].find((p) => existsSync(p) && statSync(p).isFile())
    if (target && /\.(ts|tsx)$/.test(target)) runtimeImports(target, seen)
  }
  return seen
}

it('src/routes.ts and everything it imports run without build constants', () => {
  const files = [...runtimeImports(path.resolve('src/routes.ts'))]
  expect(files.length).toBeGreaterThan(1)
  for (const file of files) {
    expect(readFileSync(file, 'utf8'), path.relative(process.cwd(), file)).not.toMatch(
      /__(SITE_MODE|SITE_URL|FORM_ENDPOINT|TURNSTILE_SITE_KEY|ANALYTICS_ID)__|import\.meta\.env/,
    )
  }
})
