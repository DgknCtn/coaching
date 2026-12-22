import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Hata her durumda sunucu loguna yazılır; Sentry'ye ne gittiği
// sentry-server.test.ts'te gerçek SDK ile sınanıyor.
const captureException = vi.fn()
const log = vi.spyOn(console, 'error').mockImplementation(() => {})

beforeEach(() => {
  vi.resetModules()
  captureException.mockClear()
  log.mockClear()
  vi.doMock('@sentry/nextjs', () => ({ captureException }))
})
afterEach(() => vi.unstubAllEnvs())

const logged = () => JSON.parse(log.mock.calls[0][1])

describe('reportError', () => {
  it('DSN yokken yalnız loga yazar', async () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', '')
    const { reportError } = await import('@/lib/observability')
    reportError(new Error('x'), { source: 'email.send' })
    await vi.dynamicImportSettled()
    expect(logged()).toMatchObject({ message: 'x', source: 'email.send' })
    expect(captureException).not.toHaveBeenCalled()
  })

  it('Supabase hata nesnesinin mesajı okunur, satır verisi loga da yazılmaz', async () => {
    const { reportError } = await import('@/lib/observability')
    reportError({ message: 'duplicate key value', details: 'Key (email)=(a@b.co) already exists.' })
    expect(logged().message).toBe('duplicate key value')
    expect(log.mock.calls[0][1]).not.toContain('a@b.co')
  })

  it('SDK çökerse çağıran etkilenmez', async () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@sentry.test/1')
    captureException.mockImplementation(() => {
      throw new Error('sdk')
    })
    const { reportError } = await import('@/lib/observability')
    expect(() => reportError(new Error('x'))).not.toThrow()
    await vi.waitFor(() => expect(captureException).toHaveBeenCalled())
  })
})
