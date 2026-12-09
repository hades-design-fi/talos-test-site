import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConstants, homePaths, resolveBuild } from './src/config/build.ts'
import { site } from './site.config.ts'

// A lower-case drive letter in the shell's cwd (c:\ vs C:\) makes Windows tooling load two copies
// of React ("Invalid hook call"). Normalise it before Vite resolves anything. (Proven fix from
// earlier Hades Design projects.)
if (process.platform === 'win32' && /^[a-z]:/.test(process.cwd())) {
  process.chdir(process.cwd()[0].toUpperCase() + process.cwd().slice(1))
}

/**
 * Fills the placeholders of index.html: default <html lang> and the home paths used by the inline
 * boot script (fresh-homepage-load detection for a signature intro).
 */
function htmlConfig(): Plugin {
  return {
    name: 'starter-html-config',
    transformIndexHtml(html) {
      return html
        .replace('<html lang="fi">', `<html lang="${site.defaultLocale}">`)
        .replace('"%HOME_PATHS%"', JSON.stringify(homePaths()))
    },
  }
}

export default defineConfig(({ mode }) => {
  // .env files may override site.config.ts; real environment variables win over .env files.
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  const build = resolveBuild(env)
  return {
    root: process.cwd(),
    base: build.basePath,
    plugins: [react(), tailwindcss(), htmlConfig()],
    define: defineConstants(build),
    build: {
      target: 'es2022',
      outDir: build.outDir,
    },
    server: { host: '127.0.0.1' },
    preview: { host: '127.0.0.1' },
  }
})
