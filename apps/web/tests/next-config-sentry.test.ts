import { afterEach, describe, expect, it, vi } from 'vitest'

// Tarayıcıdaki hata, CSP izin vermezse hiçbir belirti göstermeden kaybolur.
async function connectSrc(dsn: string) {
  vi.resetModules()
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://proje.supabase.co')
  vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', dsn)
  const { default: config } = await import('../next.config')
  const [{ headers }] = await config.headers!()
  const csp = headers.find(header => header.key === 'Content-Security-Policy')!.value
  return csp.match(/connect-src ([^;]+)/)![1]
}

afterEach(() => vi.unstubAllEnvs())

describe('CSP · hata kayıtları', () => {
  it('DSN tanımlıysa yalnız onun sunucusuna izin verilir', async () => {
    expect(await connectSrc('https://anahtar@o1.ingest.de.sentry.io/2')).toBe(
      "'self' https://proje.supabase.co https://o1.ingest.de.sentry.io"
    )
  })

  it('DSN yoksa izin açılmaz', async () => {
    expect(await connectSrc('')).toBe("'self' https://proje.supabase.co")
  })
})
