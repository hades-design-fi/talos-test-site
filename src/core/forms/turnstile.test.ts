/**
 * The invisible Turnstile flow with a fake widget API (Node environment, no real script): one
 * hidden widget per page view, a fresh single-use token per submission, failures as errors.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getTurnstileToken, loadTurnstile, resetTurnstileForTests, type TurnstileApi } from './turnstile'

type Options = Parameters<TurnstileApi['render']>[1]

function fakeTurnstile(behaviour: (options: Options, run: number) => void) {
  let options: Options | undefined
  let runs = 0
  const api = {
    render: vi.fn((_c: HTMLElement, o: Options) => {
      options = o
      return 'widget-1'
    }),
    execute: vi.fn(() => behaviour(options!, ++runs)),
    reset: vi.fn(),
    remove: vi.fn(),
  }
  return api
}

const appended: unknown[] = []

beforeEach(() => {
  resetTurnstileForTests()
  appended.length = 0
  vi.stubGlobal('document', {
    createElement: () => ({ setAttribute() {}, remove() {} }),
    body: { appendChild: (el: unknown) => appended.push(el) },
    head: { appendChild: vi.fn() },
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('Turnstile (invisible)', () => {
  it('renders one hidden widget that runs only on demand, then returns a fresh token per call', async () => {
    const api = fakeTurnstile((o, run) => o.callback?.(`token-${run}`))
    vi.stubGlobal('window', { turnstile: api })
    await expect(getTurnstileToken('site-key', 'contact', 'fi')).resolves.toBe('token-1')
    await expect(getTurnstileToken('site-key', 'contact', 'fi')).resolves.toBe('token-2')
    expect(api.render).toHaveBeenCalledTimes(1)
    expect(appended).toHaveLength(1)
    expect(api.render.mock.calls[0][1]).toMatchObject({
      sitekey: 'site-key',
      action: 'contact',
      language: 'fi',
      execution: 'execute',
      'response-field': false,
    })
    // Tokens are single-use: the widget is reset before every run.
    expect(api.reset).toHaveBeenCalledTimes(2)
  })

  it('turns widget errors and unsupported browsers into rejections', async () => {
    vi.stubGlobal('window', { turnstile: fakeTurnstile((o) => o['error-callback']?.('110200')) })
    await expect(getTurnstileToken('k', 'contact', 'fi')).rejects.toThrow('turnstile-error-110200')
    resetTurnstileForTests()
    vi.stubGlobal('window', { turnstile: fakeTurnstile((o) => o['unsupported-callback']?.()) })
    await expect(getTurnstileToken('k', 'contact', 'fi')).rejects.toThrow('turnstile-unsupported')
  })

  it('gives up when no token arrives', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('window', { turnstile: fakeTurnstile(() => undefined) })
    const token = getTurnstileToken('k', 'contact', 'fi')
    const check = expect(token).rejects.toThrow('turnstile-timeout')
    await vi.advanceTimersByTimeAsync(15000)
    await check
  })

  it('loads the script explicitly, once, and never without a site key', async () => {
    const win: { turnstile?: unknown; __starterTurnstileLoaded?: () => void } = {}
    vi.stubGlobal('window', win)
    await expect(loadTurnstile('')).rejects.toThrow('missing-site-key')
    const first = loadTurnstile('k')
    expect(loadTurnstile('k')).toBe(first)
    const script = (document.head.appendChild as ReturnType<typeof vi.fn>).mock.calls[0][0] as { src: string }
    expect(script.src).toBe('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__starterTurnstileLoaded')
    win.turnstile = fakeTurnstile(() => undefined)
    win.__starterTurnstileLoaded!()
    await expect(first).resolves.toBe(win.turnstile)
  })
})
