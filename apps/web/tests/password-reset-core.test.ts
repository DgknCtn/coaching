import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

// ŞİFRE SIFIRLAMA ÇEKİRDEĞİ (web "Şifremi unuttum" + mobil uç ortak).
// Kullanıcı numaralandırması yok: kayıtlı olmayan adres ve Supabase hatası
// aynı nötr yanıtı alır; yalnız hız sınırı söylenir.

vi.mock('server-only', () => ({}))
const checkRateLimit = vi.fn()
vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: (...a: unknown[]) => checkRateLimit(...a),
  rateLimitMessage: (s: number) => `${s} sn sonra tekrar deneyin.`,
}))
const logAuthEvent = vi.fn()
vi.mock('@/lib/auth-audit', () => ({
  logAuthEvent: (...a: unknown[]) => logAuthEvent(...a),
  resolveProfileIdByEmail: vi.fn(async () => null),
}))
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }))

const { passwordResetRequest } = await import('@/lib/auth/login-core')

function client(error: { message: string } | null = null) {
  const resetPasswordForEmail = vi.fn(async () => ({ error }))
  return { supabase: { auth: { resetPasswordForEmail } } as unknown as SupabaseClient, resetPasswordForEmail }
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://iz.test')
  checkRateLimit.mockReset().mockResolvedValue({ allowed: true })
  logAuthEvent.mockReset()
})

describe('passwordResetRequest', () => {
  it('bağlantıyı web güncelleme sayfasına yollar ve kaydeder', async () => {
    const { supabase, resetPasswordForEmail } = client()
    expect(await passwordResetRequest(supabase, 'ogretmen@ornek.com')).toEqual({ ok: true })
    expect(resetPasswordForEmail).toHaveBeenCalledWith('ogretmen@ornek.com', {
      redirectTo: 'https://iz.test/auth/callback?next=/update-password',
    })
    expect(logAuthEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'password_reset_requested' }))
  })

  it('Supabase hatası (ör. kayıtlı değil) dışarı sızmaz', async () => {
    const { supabase } = client({ message: 'User not found' })
    expect(await passwordResetRequest(supabase, 'yok@ornek.com')).toEqual({ ok: true })
  })

  it('hız sınırı söylenir, e-posta gönderilmez', async () => {
    checkRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 60 })
    const { supabase, resetPasswordForEmail } = client()
    expect(await passwordResetRequest(supabase, 'ogretmen@ornek.com')).toEqual({ ok: false, error: '60 sn sonra tekrar deneyin.' })
    expect(resetPasswordForEmail).not.toHaveBeenCalled()
  })

  it('geçersiz adres reddedilir', async () => {
    const { supabase, resetPasswordForEmail } = client()
    expect((await passwordResetRequest(supabase, 'adres-degil')).ok).toBe(false)
    expect(resetPasswordForEmail).not.toHaveBeenCalled()
  })
})
