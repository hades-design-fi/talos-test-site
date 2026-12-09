# Contact form backend – Google Apps Script

**Production only.** Demo builds never contact this backend (the demo transport sends nothing).
Set it up only after the customer has authorised the production website.

The site posts the form to a Google Apps Script web app. `Code.js` validates the message again,
verifies the **Cloudflare Turnstile** token **server-side**, applies spam limits and emails the
message to the customer (Reply-To = the visitor). Turnstile runs in **invisible mode**: the
visitor never sees a checkbox, badge or puzzle.

| File | Purpose |
|---|---|
| `Code.js` | Shared Hades Design backend – identical for every site (unit tested: `Code.test.ts`) |
| `Site.js` | Site settings: form fields and limits, allowed hostnames, Turnstile action |
| `appsscript.json` | Manifest: *Execute as: Me*, *Anyone* may call it, minimal OAuth scopes |
| `.claspignore` | Only the script files and the manifest are pushed with clasp |

**No secrets in this repository or in the website.** The Turnstile *secret key* and the
*recipient address* live only in the Apps Script project's **Script properties**
(`TURNSTILE_SECRET`, `TO_EMAIL`). The Cloudflare API token lives only in the user environment
(see step 1). Never commit `.clasprc.json` (clasp login tokens); `npm run check:secrets` fails
if one appears, and it also recognises Turnstile secrets and `…API_TOKEN=` assignments.

## 1. Match the fields

`Site.js → fields` must mirror the frontend form registered under `SITE.formId` in
`src/forms.ts` (same keys, required flags and length limits; `textarea` → `type: 'long'`,
`tel` → `type: 'phone'`, radio/select → `options`). `npm test` fails when they drift
(`site-sync.test.ts`). One Apps Script deployment serves one form.

## 2. Create the backend

1. **Turnstile widget** – `npm run turnstile -- create` (scripts/turnstile.mjs, Cloudflare API)
   creates an **invisible** widget named after the repository for the production domain
   (`deployment.productionUrl`; subdomains included, `--domains a.fi,b.fi` to choose). It prints
   the *site key* (public) and copies the *secret key* to the clipboard – it is never printed.
   Credentials: `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` as user environment variables or
   in `~/.hades-design/cloudflare.env`; the token needs only *Account → Turnstile → Edit*. Without
   API access, create the widget in the Cloudflare dashboard (Turnstile → Add widget, mode
   **Invisible**) – never Managed or Non-interactive.
2. **Apps Script project** – <https://script.google.com> → *New project*, preferably in the
   customer's or the agreed Google account. Create `Code.gs` and `Site.gs` with the contents of
   `Code.js` and `Site.js`. Enable *Project Settings → Show "appsscript.json"* and replace it
   with this folder's file. (Or push the folder with clasp.)
3. **Script properties** (*Project Settings → Script properties*): `TURNSTILE_SECRET` = paste
   the secret key, `TO_EMAIL` = the verified recipient address. Optional: `SHEET_ID` (message log
   in a Google Sheet – also add the `https://www.googleapis.com/auth/spreadsheets` scope). Then run
   `sendTestEmail` once in the editor: it grants the permissions and sends a sample message.
4. Set `Site.js → allowedHostnames` to the widget's domains (`npm run turnstile -- show` compares
   them).
5. **Deploy → New deployment → Web app**: *Execute as* **Me**, *Who has access* **Anyone**.
   Authorise, copy the web app URL.
6. Open the URL in a browser: it must answer `{"ok":true,"service":"… – contact form"}`.

After a code change, deploy a **new version of the same deployment** (Deploy → Manage
deployments → Edit → New version) so the URL stays the same.

## 3. Connect the website

The values are public, but they are production-only build variables (a demo ignores them):

| Variable | Value |
|---|---|
| `FORM_ENDPOINT` | the web app URL |
| `TURNSTILE_SITE_KEY` | the Turnstile widget's site key |

Set them as GitHub repository **variables** (Settings → Secrets and variables → Actions →
Variables, or `gh variable set TURNSTILE_SITE_KEY --body <site key>`) – the deploy workflow
passes them to the build – or in a local `.env`. `site.config.ts → forms.captchaAction` must
equal `Site.js → captchaAction` (unit tested).

Update the privacy notice at the same time: the production build lists Google (Apps Script) and
Cloudflare (Turnstile, with the Turnstile Privacy Addendum that invisible mode requires)
automatically, but `site.config.ts → privacy.updated` and the customer's retention decision
(`privacy.retention`) are yours to set.

Then send one real message from the production site (a genuine token needs a real browser)
and confirm it arrives. Production builds with a visible but unconnected form are blocked by
`npm run verify:deploy`.

## How the website talks to it

`POST` with `Content-Type: text/plain;charset=utf-8` and a JSON body is a CORS *simple request*:
the browser sends no preflight (which Apps Script cannot answer) and can read the JSON reply that
Apps Script returns through a redirect. `mode: "no-cors"` is never used. Apps Script always
answers HTTP 200, so the JSON decides: **only `{ "ok": true }` counts as delivered**; every other
reply (`validation`, `captcha`, `rate-limit`, `server`, `bad-request`), a network error or a
timeout shows an error with the alternative contact methods.

Payload: the form fields + `token` (Turnstile), `website` (honeypot), `elapsed` (ms since the
form was shown), `page` (path) and `form` (form id).

The Turnstile script loads only when a visitor starts filling in a form (`form_start`); the
hidden widget runs its check when the visitor submits, and each token is used once.

**Testing without real keys:** Cloudflare's test keys work on any domain, including `localhost`:
site key `1x00000000000000000000BB` (invisible, always passes) or `2x00000000000000000000BB`
(always fails), secret `1x0000000000000000000000000000000AA` (always passes). Test secrets accept
only the dummy token and report the hostname `example.com`, so add `example.com` to
`allowedHostnames` while testing – and remove it before going live.

## Spam protection

- Cloudflare Turnstile (invisible), verified server-side (success, expected action, allowed
  hostname); Turnstile answers pass or fail – there is no score to tune
- hidden honeypot field – bots that fill it get a silent fake success
- minimum fill-in time 2.5 s
- one message per email address per 60 s, at most 40 messages per hour in total
- length/format validation of every field; HTML-escaped email body; spreadsheet formula guard

## Permissions and quotas

The script asks to *send email as you* (`script.send_mail`) and to *connect to an external
service* (`script.external_request`, for Turnstile). A consumer Gmail account can send about
100 emails per day from Apps Script. Turnstile's free plan has unlimited verifications and up to
20 widgets per Cloudflare account (10 domains per widget): one widget per production site.
