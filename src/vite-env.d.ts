/// <reference types="vite/client" />

/** Compile-time constants injected by vite.config.ts (src/config/build.ts → defineConstants). */
declare const __SITE_MODE__: 'demo' | 'production'
/** Absolute URL the build is served from, ending with the base path. */
declare const __SITE_URL__: string
/** Production-only public integration values; always "" in demo builds. */
declare const __FORM_ENDPOINT__: string
declare const __TURNSTILE_SITE_KEY__: string
declare const __ANALYTICS_ID__: string

interface Window {
  /** Set by src/main.tsx once React has rendered/hydrated (used by the boot failsafe and tests). */
  __appReady?: boolean
}
