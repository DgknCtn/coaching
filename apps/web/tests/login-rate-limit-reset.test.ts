import { beforeEach, describe, expect, it, vi } from 'vitest'

// GİRİŞ HIZ SINIRI (199): hesap kovası ('login', 10/15 dk) ve IP kovası
// ('loginIp', 60/15 dk) ayrı; başarılı giriş hesap sayacını sıfırlar, yani
// yalnız ardışık YANLIŞ denemeler birikir. Canlı PIN testinde görüldü:
// aynı ağdaki girişler birbirini kilitliyor, yeni PIN alan öğrenci
// 15 dakika bekliyordu.

vi.mock('server-only', () => ({}))
const checkRateLimit = vi.fn(async () => ({ allowed: true, retryAfterSeconds: 0 }))
const resetLoginRateLimit = vi.fn(async () => {})
vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: (...a: unknown[]) => checkRateLimit(...(a as [])),
  resetLoginRateLimit: (...a: unknown[]) => resetLoginRateLimit(...(a as [])),
  rateLimitMessage: () => 'Çok fazla deneme',
}))
vi.mock('@/lib/auth-audit', () => ({ logAuthEvent: vi.fn(), resolveProfileIdByEmail: vi.fn(async () => null) }))
let pinOk = true
vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: () => ({ rpc: async () => ({ data: pinOk, error: null }) }),
}))

import { memberPinLogin, passwordLogin } from '@/lib/auth/login-core'

const session = { access_token: 'a', refresh_token: 'r' }
const supabase = (ok: boolean) =>
  ({
    auth: {
      signInWithPassword: async () => (ok ? { data: { session }, error: null } : { data: { session: null }, error: { message: 'Invalid login credentials', code: 'invalid_credentials' } }),
    },
  }) as never

beforeEach(() => {
  vi.stubEnv('STUDENT_LOGIN_SECRET', 'x'.repeat(64))
  vi.stubEnv('STUDENT_LOGIN_EMAIL_DOMAIN', 'ogrenci.ornek.com')
  checkRateLimit.mockClear()
  resetLoginRateLimit.mockClear()
  pinOk = true
})

describe('PIN girişi', () => {
  it('hesap ve IP kovası ayrı eylemlerle sorulur', async () => {
    await memberPinLogin(supabase(true), 'ayse.y4821', '123456')
    expect(checkRateLimit).toHaveBeenCalledWith('login', 'kod:ayse.y4821', 'loginIp')
  })
  it('başarılı giriş hesap sayacını sıfırlar', async () => {
    const r = await memberPinLogin(supabase(true), 'ayse.y4821', '123456')
    expect(r.ok).toBe(true)
    expect(resetLoginRateLimit).toHaveBeenCalledWith('kod:ayse.y4821')
  })
  it('yanlış PIN sayacı sıfırlamaz', async () => {
    pinOk = false
    const r = await memberPinLogin(supabase(true), 'ayse.y4821', '000000')
    expect(r.ok).toBe(false)
    expect(resetLoginRateLimit).not.toHaveBeenCalled()
  })
})

describe('e-posta girişi', () => {
  it('başarılıda sıfırlar, hatalıda sıfırlamaz; IP kovası ayrı', async () => {
    await passwordLogin(supabase(false), 'koc@ornek.com', 'yanlis-sifre-1')
    expect(resetLoginRateLimit).not.toHaveBeenCalled()
    await passwordLogin(supabase(true), 'koc@ornek.com', 'dogru-sifre-1')
    expect(checkRateLimit).toHaveBeenCalledWith('login', 'koc@ornek.com', 'loginIp')
    expect(resetLoginRateLimit).toHaveBeenCalledWith('koc@ornek.com')
  })
})
