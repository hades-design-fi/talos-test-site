import { describe, expect, it } from 'vitest'
import { forbiddenFile, scanRepository, scanText } from './check-secrets.mjs'

// Synthetic values are assembled at runtime so no secret-like literal exists in this file.
const join = (...parts) => parts.join('')
const jwt = (payload) =>
  [Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'), Buffer.from(JSON.stringify(payload)).toString('base64url'), 'c2lnbmF0dXJlLXZhbHVl'].join('.')

describe('check-secrets', () => {
  it('detects provider secrets, tokens and private keys', () => {
    const samples = [
      join('sk_', 'live_', 'a1B2c3D4e5F6g7H8i9J0k1L2'),
      join('wh', 'sec_', 'a1B2c3D4e5F6g7H8i9J0'),
      join('gh', 'p_', 'A'.repeat(36)),
      join('AK', 'IA', 'ABCDEFGHIJKLMNOP'),
      join('-----BEGIN ', 'PRIVATE KEY-----'),
      join('TURNSTILE_', 'SECRET = "', 'abcdefghijklmnop12', '"'),
      join('CLOUDFLARE_', 'API_TOKEN=', 'a1B2c3D4e5F6g7H8i9J0k1L2'),
      join('const secret = "0x4', 'AAAAAAA', 'B'.repeat(25), '"'),
      join('VITE_', 'PAYMENT_SECRET'),
      `const key = "${jwt({ role: 'service_role' })}"`,
    ]
    for (const s of samples) expect(scanText(s, 'f.ts'), s.slice(0, 20)).toHaveLength(1)
  })

  it('ignores harmless text and allow-listed lines', () => {
    expect(scanText('TURNSTILE_SECRET = the secret key (Script properties)', 'README.md')).toEqual([])
    expect(scanText('CLOUDFLARE_API_TOKEN = your token (user environment variable)', 'README.md')).toEqual([])
    // A public Turnstile site key is meant to be in the build.
    expect(scanText(join('TURNSTILE_SITE_KEY=0x4', 'AAAAAAA', 'C'.repeat(14)), '.env')).toEqual([])
    expect(scanText(`const anon = "${jwt({ role: 'anon' })}"`, 'f.ts')).toEqual([])
    expect(scanText(`${join('AI', 'za', 'B'.repeat(35))} // check-secrets: allow`, 'f.ts')).toEqual([])
  })

  it('flags committed credential files but not the examples', () => {
    expect(forbiddenFile('.env')).toBeTruthy()
    expect(forbiddenFile('config/.env.production')).toBeTruthy()
    expect(forbiddenFile('apps-script/.clasprc.json')).toBeTruthy()
    expect(forbiddenFile('service-account.json')).toBeTruthy()
    expect(forbiddenFile('.env.example')).toBeNull()
    expect(forbiddenFile('apps-script/.clasp.json')).toBeNull()
  })

  it('the starter repository itself contains no secrets', () => {
    expect(scanRepository(process.cwd())).toEqual([])
  })
})
