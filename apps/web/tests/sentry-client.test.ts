import type { ErrorEvent } from '@sentry/nextjs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// TARAYICI TARAFI. SDK ilk yüke girmediği için iki şey elle yapılıyor:
// inene kadar çıkan hatayı bekletmek ve sunucuda zaten kaydedilmiş hatayı
// ikinci kez göndermemek.

const captureException = vi.fn()
let idle: (() => void) | undefined

beforeEach(() => {
  vi.resetModules()
  captureException.mockClear()
  idle = undefined
  vi.doMock('@/lib/sentry/browser', () => ({ captureException }))
  vi.stubGlobal('window', Object.assign(new EventTarget(), { requestIdleCallback: (run: () => void) => (idle = run) }))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const crash = (error: Error) => window.dispatchEvent(Object.assign(new Event('error'), { error }))
const reject = (reason: Error) => window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason }))

describe('SDK inene kadar', () => {
  it('çıkan hatalar bekletilir, SDK gelince gönderilir', async () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@sentry.test/1')
    await import('@/instrumentation-client')
    const [first, second] = [new Error('erken'), new Error('söz')]
    crash(first)
    reject(second)
    expect(captureException).not.toHaveBeenCalled()

    idle!()
    await vi.waitFor(() => expect(captureException).toHaveBeenCalledTimes(2))
    expect(captureException.mock.calls.map(([error]) => error)).toEqual([first, second])

    // Bundan sonrası SDK'nın; iki kez kaydedilmesin.
    crash(new Error('geç'))
    expect(captureException).toHaveBeenCalledTimes(2)
  })

  it('DSN yoksa hiçbir şey dinlenmez ve indirilmez', async () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', '')
    await import('@/instrumentation-client')
    crash(new Error('x'))
    expect(idle).toBeUndefined()
  })
})

describe('sunucuda kaydedilen hata', () => {
  const event = { type: undefined, message: 'x' } as ErrorEvent
  const digested = Object.assign(new Error('x'), { digest: '4130317649' })

  it('tarayıcıdan ikinci kez gönderilmez', async () => {
    const { sentryOptions } = await import('@/lib/sentry/options')
    expect(sentryOptions.beforeSend(event, { originalException: digested })).toBeNull()
    expect(sentryOptions.beforeSend(event, { originalException: new Error('y') })).not.toBeNull()
  })

  it('sunucunun kendi kaydı düşmez', async () => {
    vi.unstubAllGlobals()
    const { sentryOptions } = await import('@/lib/sentry/options')
    expect(sentryOptions.beforeSend(event, { originalException: digested })).not.toBeNull()
  })
})
