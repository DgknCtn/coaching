import { afterEach, describe, expect, it, vi } from 'vitest'

// İÇERİK GÜVENLİK KURALI (next.config.ts). Eksik izin hata vermez, içerik
// sessizce kaybolur: Hata Defteri fotoğrafları imzalı Supabase Storage
// adresinden gelir ve img-src'de köken yazmadığı için web'de hiç
// görünmüyordu (docs/web-ux-plan.md, H6).
async function imgSrc(supabaseUrl: string) {
  vi.resetModules()
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', supabaseUrl)
  const { default: config } = await import('../next.config')
  const [{ headers }] = await config.headers!()
  const csp = headers.find(header => header.key === 'Content-Security-Policy')!.value
  return csp.match(/img-src ([^;]+)/)![1]
}

afterEach(() => vi.unstubAllEnvs())

describe('CSP · img-src', () => {
  it('Supabase kökenine izin verir (Hata Defteri fotoğrafları)', async () => {
    expect(await imgSrc('https://proje.supabase.co')).toBe("'self' data: blob: https://proje.supabase.co")
  })

  it('adres tanımsızsa başka kaynağa izin açılmaz', async () => {
    expect(await imgSrc('')).toBe("'self' data: blob:")
  })
})
