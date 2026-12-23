import { describe, expect, it } from 'vitest'
import { readRepo } from './helpers/repo'

// MOBİL GİZLİLİK BİLDİRİMİ (Apple privacy manifest + App Privacy formu).
// Uygulamanın gönderdiği veri bildirimde olmalı; uyumsuzluk mağaza reddi
// sebebidir. Hata izleme (Sentry) açıkken çökme ve tanı verisi kimlikle
// BAĞLI OLMADAN beyan edilir (sendDefaultPii kapalı, kayıt temizlenir).
const config = readRepo('apps/mobile/app.config.ts')
const sentry = readRepo('apps/mobile/src/lib/sentry.ts')

describe('mobil gizlilik bildirimi', () => {
  it('izleme (tracking) yok', () => {
    expect(config).toMatch(/NSPrivacyTracking:\s*false/)
    expect(config).not.toMatch(/NSPrivacyCollectedDataTypeTracking:\s*true/)
  })

  it('kimliksiz sayaç beyan edilmiş ve kullanıcı bilgisi göndermiyor', () => {
    expect(config).toContain('NSPrivacyCollectedDataTypeProductInteraction')
    expect(readRepo('apps/mobile/src/lib/measure.ts')).not.toMatch(/auth: true|supabase|deviceId/)
    expect(readRepo('apps/mobile/store/privacy-answers.md')).toContain('Product Interaction')
  })

  it('Sentry kullanılıyorsa çökme ve tanı verisi beyan edilmiş, kimlikle bağlı değil', () => {
    if (!/Sentry\.init/.test(sentry)) return
    expect(config).toContain('NSPrivacyCollectedDataTypeCrashData')
    expect(config).toContain('NSPrivacyCollectedDataTypeOtherDiagnosticData')
    expect(sentry).toMatch(/sendDefaultPii:\s*false/)
    expect(sentry).toMatch(/attachScreenshot:\s*false/)
  })

  it('uygulama işlevi verileri beyan edilmiş (ad, e-posta, telefon, fotoğraf, kullanıcı içeriği)', () => {
    for (const t of ['Name', 'EmailAddress', 'PhoneNumber', 'PhotosorVideos', 'OtherUserContent', 'UserID'])
      expect(config).toContain(`NSPrivacyCollectedDataType${t}`)
  })
})
