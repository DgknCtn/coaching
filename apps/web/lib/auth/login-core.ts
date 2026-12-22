import 'server-only'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { authErrorToTr } from '@/lib/auth-errors'
import { loginSchema, forgotPasswordSchema, firstIssue } from '@/lib/validation'
import { checkRateLimit, rateLimitMessage, resetLoginRateLimit } from '@/lib/rate-limit'
import { logAuthEvent, resolveProfileIdByEmail } from '@/lib/auth-audit'
import {
  studentLoginConfigured,
  studentLoginEmail,
  studentLoginPassword,
  USERNAME_PATTERN,
} from '@/lib/student-login'
import { createServiceClient } from '@/lib/supabase/service'

// GİRİŞ ÇEKİRDEĞİ — web ve mobil için TEK yol (docs/mobile-plan.md §3.4).
//
// Web'in giriş eylemleri (app/(auth)/actions.ts) ve mobil uçlar
// (app/api/mobile/auth/*) aynı fonksiyonları çağırır. Hız sınırı, kilit
// mesajları, giriş kaydı ve PIN sırrı burada bir kez yazılır; mobil ayrı
// bir kopya tutmaz, bu yüzden denetimde (O-02/O-03/O-04) kapanan açıklar
// mobil yoldan geri açılamaz.
//
// Oturumu kimin tutacağını ÇAĞIRAN seçer: web çerez yazan istemciyi verir,
// mobil uç kalıcı olmayan bir istemci verip dönen oturumu cihaza iletir.

export type LoginResult =
  | { ok: true; session: Session | null; method: 'password' | 'pin' }
  | { ok: false; error: string }

export async function passwordLogin(
  supabase: SupabaseClient,
  email: string,
  password: string
): Promise<LoginResult> {
  const parsed = loginSchema.safeParse({ email, password })
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) }

  // Kaba kuvvet savunması (050). Doğrulamadan SONRA, kimlik denemesinden
  // ÖNCE: biçimsel olarak geçersiz girdiler sayacı boşa harcamasın.
  const limit = await checkRateLimit('login', parsed.data.email, 'loginIp')

  if (!limit.allowed) {
    // ENGELLENEN DENEME DE KAYDEDİLİR. Yalnız başarısız girişleri
    // yazsaydık, kaba kuvvet saldırısı tam da yoğunlaştığı anda
    // görünmez olurdu: sınıra takılan denemeler hiç loglanmadığı için
    // panelde saldırı biter gibi görünürdü.
    await logAuthEvent({
      type: 'login.rate_limited',
      profileId: await resolveProfileIdByEmail(supabase, parsed.data.email),
      detail: { retryAfterSeconds: limit.retryAfterSeconds },
    })
    return { ok: false, error: rateLimitMessage(limit.retryAfterSeconds) }
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    await logAuthEvent({
      type: 'login.failed',
      profileId: await resolveProfileIdByEmail(supabase, parsed.data.email),
      // Hata METNİ değil TÜRÜ yazılır: Supabase'in mesajı zamanla
      // değişebilir ve girilen adresi içerebilir.
      detail: { reason: error.code ?? 'unknown' },
    })
    return { ok: false, error: authErrorToTr(error.message) }
  }

  // Hesap sayacı yalnız ardışık yanlış denemeleri saysın (199).
  await resetLoginRateLimit(parsed.data.email)
  // Oturum artık var; profil kimliği doğrudan okunabiliyor.
  await logAuthEvent({
    type: 'login.success',
    profileId: await resolveProfileIdByEmail(supabase, parsed.data.email),
    detail: { method: 'password' },
  })
  return { ok: true, session: data.session, method: 'password' }
}

// ============================================================
// KULLANICI ADI + PIN (öğrenci ve veli, 138)
// ============================================================

export const memberCodeSchema = z.object({
  username: z.string().trim().toLowerCase().regex(USERNAME_PATTERN, 'Kullanıcı adınızı kontrol edin.'),
  pin: z.string().trim().regex(/^[0-9]{6}$/, 'PIN 6 haneli olmalı.'),
})

// Kullanıcı adı yok, PIN yanlış, kilitli, giriş kapalı — hepsi AYNI mesaj:
// hangisi olduğunu söylemek kullanıcı adlarını numaralandırmaya açardı.
export const MEMBER_GENERIC =
  'Kullanıcı adı ya da PIN hatalı. Birkaç yanlış denemeden sonra giriş 15 dakika kilitlenir.'

export async function memberPinLogin(
  supabase: SupabaseClient,
  username: string,
  pin: string
): Promise<LoginResult> {
  if (!studentLoginConfigured()) return { ok: false, error: 'Geçerli bir e-posta adresi girin.' }
  const parsed = memberCodeSchema.safeParse({ username, pin })
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? MEMBER_GENERIC }

  // Uygulama düzeyinde hız sınırı; asıl kilit veritabanında (119).
  const limit = await checkRateLimit('login', `kod:${parsed.data.username}`, 'loginIp')
  if (!limit.allowed) return { ok: false, error: rateLimitMessage(limit.retryAfterSeconds) }

  // SERVİS İSTEMCİSİ (Denetim 2026-11 · O-03): verify_member_pin yalnız
  // service_role'e açık (165). Anon'a açıkken yukarıdaki IP sınırı
  // doğrudan REST çağrısıyla atlanabiliyordu. Oturum açma (aşağıda)
  // çağıranın istemcisinde kalır.
  let ok: unknown = null
  let error: unknown = null
  try {
    const result = await createServiceClient().rpc('verify_member_pin', {
      p_username: parsed.data.username,
      p_pin: parsed.data.pin,
    })
    ok = result.data
    error = result.error
  } catch (e) {
    // Servis anahtarı yoksa giriş AÇILMAZ (hız sınırının aksine): PIN
    // doğrulanamadan oturum verilemez.
    error = e
  }
  if (error || ok !== true) {
    // Kullanıcı adı KAYDA YAZILMAZ (girilen metin kişisel veri olabilir).
    await logAuthEvent({ type: 'login.failed', detail: { method: 'pin' } })
    return { ok: false, error: MEMBER_GENERIC }
  }

  const email = studentLoginEmail(parsed.data.username)
  const { data, error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password: studentLoginPassword(parsed.data.username),
  })
  if (signInError) return { ok: false, error: MEMBER_GENERIC }

  // Hesap sayacı yalnız ardışık yanlış denemeleri saysın (199).
  await resetLoginRateLimit(`kod:${parsed.data.username}`)
  await logAuthEvent({
    type: 'login.success',
    profileId: await resolveProfileIdByEmail(supabase, email),
    detail: { method: 'pin' },
  })
  return { ok: true, session: data.session, method: 'pin' }
}

// ============================================================
// TEK GİRİŞ: girdide `@` varsa e-posta + şifre, yoksa kullanıcı adı + PIN.
// Kullanıcı adı deseni `@` içeremediği için (USERNAME_PATTERN) iki yol
// çakışmaz.
// ============================================================

export async function unifiedLogin(
  supabase: SupabaseClient,
  identifier: string,
  secret: string
): Promise<LoginResult> {
  const id = identifier.trim()
  if (!id) return { ok: false, error: 'E-posta adresinizi ya da kullanıcı adınızı yazın.' }
  if (id.includes('@')) return passwordLogin(supabase, id, secret)
  return memberPinLogin(supabase, id, secret)
}

/**
 * "PIN'imi unuttum" — öğretmenin paneline bir istek düşer (143).
 *
 * Yanıt HER DURUMDA aynı: kullanıcı adı yoksa da, istek zaten açıksa da.
 * Aksi halde bu form kullanıcı adlarının varlığını sorgulamaya yarardı.
 */
export async function pinResetRequest(
  supabase: SupabaseClient,
  username: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = memberCodeSchema.shape.username.safeParse(username)
  if (!parsed.success) return { ok: false, error: 'Kullanıcı adınızı kontrol edin.' }

  const limit = await checkRateLimit('passwordReset', `pin:${parsed.data}`)
  if (!limit.allowed) return { ok: false, error: rateLimitMessage(limit.retryAfterSeconds) }

  await supabase.rpc('request_pin_reset', { p_username: parsed.data })
  return { ok: true }
}

/**
 * Şifre sıfırlama bağlantısı (öğretmen/admin). Web'in "Şifremi unuttum"u ve
 * mobil `/api/mobile/auth/password-reset` aynı yoldan geçer.
 *
 * Kullanıcı numaralandırmasını engellemek için sonuç HER DURUMDA aynı:
 * adres kayıtlı olmasa da, Supabase hata dönse de aynı nötr yanıt. Tek
 * istisna hız sınırı; orada beklemesi gerektiğini söylemek yardımcı ve
 * adres kayıtlı olsun olmasın aynı şekilde tetiklenir.
 *
 * Bağlantı web'in /update-password sayfasına döner; uygulamaya dönüş
 * Universal Links ile (P11).
 */
export async function passwordResetRequest(
  supabase: SupabaseClient,
  email: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = forgotPasswordSchema.safeParse({ email })
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) }

  const limit = await checkRateLimit('passwordReset', parsed.data.email)
  if (!limit.allowed) return { ok: false, error: rateLimitMessage(limit.retryAfterSeconds) }

  const redirectTo = `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/update-password`
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, { redirectTo })
  if (error && /rate limit|too many/i.test(error.message)) return { ok: false, error: authErrorToTr(error.message) }

  // Denetim kaydı: bilinen hesaba kimlikle, değilse kimliksiz; yanıt aynı kalır.
  await logAuthEvent({
    type: 'password_reset_requested',
    profileId: await resolveProfileIdByEmail(supabase, parsed.data.email),
  })
  return { ok: true }
}
