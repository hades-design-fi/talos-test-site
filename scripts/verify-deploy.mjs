/**
 * DEPLOYMENT GATE – run on the built site right before publishing (the deploy workflow does).
 * Refuses to publish when the build could be the wrong project, the wrong repository, an
 * unconfigured starter, or a demo/production mix-up.
 *
 *   npm run build && npm run verify:deploy
 *
 * In GitHub Actions it also checks that site.config.ts → deployment.repository / githubOwner
 * match the repository that is actually being deployed (GITHUB_REPOSITORY).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { resolveBuild } from '../src/config/build.ts'
import { site as projectSite } from '../site.config.ts'
import { isMain } from './lib/is-main.mjs'

export const STARTER_ID = 'hades-design-starter'
export const STARTER_NAME = 'Hades Starter'
const PLACEHOLDER_FAVICON = 'Neutral starter placeholder'

function htmlFiles(dir, prefix = '') {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name)
    const rel = prefix ? `${prefix}/${name}` : name
    if (statSync(full).isDirectory()) return name === 'assets' ? [] : htmlFiles(full, rel)
    return name.endsWith('.html') ? [rel] : []
  })
}

export function verifyDeploy({ site, packageName, build, dir, env = {} }) {
  const errors = []
  const warnings = []

  if (packageName === STARTER_ID || site.deployment.repository === STARTER_ID) {
    errors.push('This is the Hades Design starter itself (package/repository name). Initialise a customer project with scripts/new-project.mjs and deploy that instead.')
  }
  if (site.name === STARTER_NAME) errors.push('site.config.ts → name is still the starter default.')

  if (env.GITHUB_REPOSITORY) {
    const [owner, repo] = env.GITHUB_REPOSITORY.split('/')
    if (repo !== site.deployment.repository) {
      errors.push(`Repository mismatch: deploying ${env.GITHUB_REPOSITORY} but site.config.ts → deployment.repository is "${site.deployment.repository}".`)
    }
    if (site.deployment.githubOwner && owner.toLowerCase() !== site.deployment.githubOwner.toLowerCase()) {
      errors.push(`Owner mismatch: deploying to ${owner} but site.config.ts → deployment.githubOwner is "${site.deployment.githubOwner}".`)
    }
  }

  if (!build.siteUrl.startsWith('https://')) {
    errors.push(`Site URL ${build.siteUrl} is not https – set deployment.githubOwner (demo) or deployment.productionUrl (production), or SITE_URL.`)
  }

  const zeusOnly = Object.entries(site.integrations).filter(([, v]) => v.selected).map(([k]) => k)
  if (zeusOnly.length && site.package !== 'zeus') errors.push(`Integrations ${zeusOnly.join(', ')} are Zeus add-ons but package is "${site.package}".`)
  if (site.locales.length > 1 && site.package !== 'zeus') warnings.push(`${site.locales.length} locales on a ${site.package} site – additional languages are a Zeus add-on.`)

  if (!existsSync(dir)) {
    errors.push(`${dir} not found – build first.`)
    return { errors, warnings }
  }

  const files = htmlFiles(dir)
  const read = (f) => readFileSync(path.join(dir, f), 'utf8')
  const pages = files.map((f) => ({ file: f, html: read(f) }))

  if (pages.some((p) => p.html.includes('data-starter-example'))) {
    errors.push('The starter test interface (src/examples) is still in the build. Build the customer design and delete src/examples.')
  }
  for (const p of pages) {
    const body = p.html.slice(p.html.indexOf('<body'))
    if (/\bTODO\b/.test(body) || /\bTODO\b/.test(p.html.match(/<head>[\s\S]*<\/head>/)?.[0] ?? '')) errors.push(`${p.file}: contains a TODO placeholder.`)
  }

  // Tietosuojaseloste: mandatory on every site, demo and production (Prompt.md §11).
  const notices = pages.filter((p) => p.html.includes('data-privacy-notice'))
  if (!notices.length) {
    errors.push('No privacy notice (tietosuojaseloste) page – add a route with id "privacy" that renders <PrivacyNotice> (src/core/privacy).')
  } else {
    const missingLink = pages.filter((p) => !p.html.includes('data-privacy-link')).map((p) => p.file)
    if (missingLink.length) errors.push(`No link to the privacy notice on ${missingLink.join(', ')} – put <PrivacyLink> in the footer.`)
    if (pages.some((p) => p.html.includes('data-form=')) && !notices.some((p) => p.html.includes('data-privacy-form'))) {
      errors.push('The site shows a form but the privacy notice does not describe it – pass every form to <PrivacyNotice forms={…}>.')
    }
    if (build.mode === 'production' && !Object.values(site.privacy?.retention ?? {}).some((v) => v?.trim())) {
      warnings.push('site.config.ts → privacy.retention is empty: the notice uses a generic sentence. Confirm the retention period with the customer.')
    }
  }
  if (env.RECAPTCHA_SITE_KEY) warnings.push('RECAPTCHA_SITE_KEY is set but no longer used: the forms use Cloudflare Turnstile (TURNSTILE_SITE_KEY) since starter 2.0.')

  const favicon = path.join(dir, 'favicon.svg')
  if (existsSync(favicon) && readFileSync(favicon, 'utf8').includes(PLACEHOLDER_FAVICON)) {
    ;(build.mode === 'production' ? errors : warnings).push('favicon.svg is still the starter placeholder.')
  }

  const robots = (html) => html.match(/<meta[^>]*name="robots"[^>]*content="([^"]*)"/)?.[1] ?? ''

  if (build.mode === 'demo') {
    for (const p of pages) if (!robots(p.html).startsWith('noindex')) errors.push(`${p.file}: demo page without noindex.`)
    if (pages.some((p) => p.file !== '404.html' && !p.html.includes('data-demo-notice'))) errors.push('Demo pages must show the footer "Konseptidemo" notice.')
    if (existsSync(path.join(dir, 'CNAME'))) errors.push('Demo build contains a CNAME file – a demo must never claim the customer domain.')
    if (existsSync(path.join(dir, 'sitemap.xml'))) errors.push('Demo build contains sitemap.xml.')
  } else {
    const url = site.deployment.productionUrl
    if (!url) errors.push('Production mode requires site.config.ts → deployment.productionUrl.')
    else if (/(^|\.)example\.(com|fi|org|net)$/i.test(new URL(url).hostname)) errors.push(`productionUrl ${url} is an example domain.`)
    if (url && !build.siteUrl.startsWith(new URL(url).origin)) errors.push(`Built for ${build.siteUrl} but the authorised production URL is ${url}.`)
    if (pages.some((p) => /Konseptidemo/i.test(p.html))) errors.push('Production build contains "Konseptidemo".')
    const home = pages.find((p) => p.file === 'index.html')
    if (home && !robots(home.html).startsWith('index')) errors.push('Production home page is not indexable.')
    if (!existsSync(path.join(dir, 'sitemap.xml'))) errors.push('Production build has no sitemap.xml.')
    if (build.cname) {
      const cname = existsSync(path.join(dir, 'CNAME')) ? read('CNAME').trim() : ''
      if (cname !== build.cname) errors.push(`CNAME is "${cname}" but the production host is ${build.cname}.`)
    }
    if (pages.some((p) => p.html.includes('data-form-transport="disabled"'))) {
      errors.push('A form is shown but not connected (production needs FORM_ENDPOINT + TURNSTILE_SITE_KEY, see apps-script/README.md) – or remove the form.')
    }
  }
  return { errors, warnings }
}

if (isMain(import.meta.url)) {
  const build = resolveBuild(process.env)
  const packageName = JSON.parse(readFileSync('package.json', 'utf8')).name
  const dir = path.resolve(build.outDir)
  const { errors, warnings } = verifyDeploy({ site: projectSite, packageName, build, dir, env: process.env })
  for (const w of warnings) console.warn(`warn  ${w}`)
  for (const e of errors) console.error(`error ${e}`)
  console.log(`\nverify-deploy (${build.mode} → ${build.siteUrl}): ${errors.length ? `BLOCKED – ${errors.length} error(s)` : 'OK to publish'}`)
  process.exit(errors.length ? 1 : 0)
}
