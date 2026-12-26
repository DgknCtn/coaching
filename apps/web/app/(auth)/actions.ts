'use server'

import { choiceHref, packageChoice } from '@/lib/billing/package-choice'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { authErrorToTr } from '@/lib/auth-errors'
import {
  passwordResetSchema,
  firstIssue,
} from '@/lib/validation'
import { readReferralCode, clearReferralCode } from '@/lib/referral'
import { passwordLogin, unifiedLogin, pinResetRequest, passwordResetRequest } from '@/lib/auth/login-core'
import { logAuthEvent } from '@/lib/auth-audit'
import { registerTeacher } from '@/lib/auth/register-core'

/** Açık yönlendirme koruması: yalnız kendi sitemiz içindeki yollar. */
function safeInternalPath(next: string | undefined): string {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/'
}

/**
 * @param next Girişten sonra gidilecek uygulama içi yol (açık yönlendirme
 *   korumasından geçer).
 */
export async function loginAction(email: string, password: string, next?: string) {
  // Mantık lib/auth/login-core.ts'te; mobil uçlar da aynısını kullanır.
  const result = await passwordLogin(await createClient(), email, password)
  if (!result.ok) return { error: result.error }
  redirect(safeInternalPath(next))
}

// ============================================================
// TEK GİRİŞ EKRANI
//
// Koç, öğrenci ve veli aynı formdan girer; rol sorulmaz. Girdide `@`
// varsa e-posta + şifre (koç ya da e-postayla katılmış üye), yoksa
// öğretmenin verdiği kullanıcı adı + PIN (lib/auth/login-core.ts).
// ============================================================

export async function unifiedLoginAction(identifier: string, secret: string, next?: string) {
  const result = await unifiedLogin(await createClient(), identifier, secret)
  if (!result.ok) return { error: result.error }
  // PIN ile giren öğrenci ve veli her zaman köke gider; kök üyeliğe göre
  // panele yönlendirir.
  redirect(result.method === 'pin' ? '/' : safeInternalPath(next))
}

/** "PIN'imi unuttum" — öğretmenin paneline bir istek düşer (143). */
export async function requestPinResetAction(username: string) {
  const result = await pinResetRequest(await createClient(), username)
  if (!result.ok) return { error: result.error }
  return { success: true as const }
}

export async function registerAction(
  fullName: string,
  email: string,
  password: string,
  workspaceName?: string,
  partnerCode?: string,
  /** Landing ölçümü: hangi bölümün CTA'sı (lib/signup-source.ts). */
  source?: string | null,
  /** "Hemen satın al" ile gelenin seçtiği paket; yoksa deneme. */
  choice?: { paket?: string; ay?: string }
) {
  // Kural lib/auth/register-core.ts'te, mobil uçla ortak. Partner atfı: önce
  // FORMA ELLE GİRİLEN kod (daha yeni ve bilinçli niyet), yoksa `?ref=` çerezi.
  const result = await registerTeacher(
    await createClient(),
    { fullName, email, password, workspaceName, partnerCode },
    { partnerCode: await readReferralCode(), source }
  )
  if (!result.ok) return { error: result.error }
  if ('needsVerification' in result) return { needsVerification: true, email: result.email }

  // Atıf kullanıldı; çerez silinir. Silinmezse aynı tarayıcıdan açılan
  // ikinci hesap da aynı partnere yazılırdı.
  await clearReferralCode()

  // Ödeme ekranı yalnız "Hemen satın al" diyene çıkar; denemeyi seçen
  // doğrudan paneline girer ve istediği an üst banttan satın alır.
  const pkg = packageChoice(choice ?? {})
  redirect(pkg ? choiceHref('/kurulum/odeme', pkg) : '/teacher')
}

/**
 * Şifre sıfırlama bağlantısı gönderir. Kural ve nötr yanıt
 * `passwordResetRequest`'te (lib/auth/login-core.ts), mobil uçla ortak.
 */
export async function requestPasswordResetAction(email: string) {
  const result = await passwordResetRequest(await createClient(), email)
  return result.ok ? { success: true } : { error: result.error }
}

export async function updatePasswordAction(password: string, passwordConfirm: string) {
  const parsed = passwordResetSchema.safeParse({ password, passwordConfirm })
  if (!parsed.success) return { error: firstIssue(parsed.error) }

  const supabase = await createClient()

  // Oturum yoksa (bağlantının süresi dolmuş, callback atlanmış) güncelleme
  // yapılamaz; kullanıcıyı yeni bağlantı istemeye yönlendir.
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return { error: 'Sıfırlama bağlantısı geçersiz veya süresi dolmuş. Yeni bir bağlantı isteyin.' }
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password })
  if (error) return { error: authErrorToTr(error.message) }

  const { data: profile } = await supabase
    .from('profiles')
    .select('id')
    .eq('auth_user_id', user.id)
    .maybeSingle()
  await logAuthEvent({
    type: 'password_changed',
    profileId: (profile as { id: string } | null)?.id ?? null,
  })

  redirect('/')
}

/**
 * @param returnTo Yalnız davet linkine dönüş için: "Başka hesapla gir"
 *   diyen davetli, oturumu kapattıktan sonra AYNI davete döner. Başka her
 *   değer yok sayılır (açık yönlendirme koruması).
 */
export async function logoutAction(returnTo?: string) {
  const supabase = await createClient()

  // ÇIKIŞTAN ÖNCE kaydedilir: signOut() sonrası oturum yok, profil
  // kimliği çözülemez ve kayıt sahipsiz kalırdı.
  const { data } = await supabase
    .from('profiles')
    .select('id')
    .eq('auth_user_id', (await supabase.auth.getClaims()).data?.claims?.sub ?? '')
    .maybeSingle()
  await logAuthEvent({ type: 'logout', profileId: (data as { id: string } | null)?.id ?? null })

  await supabase.auth.signOut()
  if (returnTo && /^\/invite\/[0-9a-f]{64}$/.test(returnTo)) redirect(returnTo)
  redirect('/login')
}

/**
 * Google ile giriş / kayıt.
 *
 * ============================================================
 * NEDEN AYRI BİR CALLBACK GEREKMİYOR
 *
 * `/auth/callback` zaten sağlayıcıdan bağımsız: gelen `code` değerini
 * `exchangeCodeForSession` ile oturuma çeviriyor. Bu, e-posta
 * bağlantılarında da OAuth'ta da aynı PKCE akışı. Yeni bir rota
 * eklemek, aynı işi ikinci kez yazmak olurdu.
 *
 * ÇALIŞMA ALANI BURADA KURULMAZ: OAuth'ta kayıt formu yok, dolayısıyla
 * ad ve çalışma alanı adı elimizde değil. Kurulum, kullanıcı oturumla
 * `/` adresine döndüğünde yapılıyor (app/page.tsx) — orada Google'ın
 * verdiği ad üst veriden okunuyor.
 *
 * PARTNER ATFI KAYBOLMUYOR: kod çerezde duruyor ve çerez Google'a gidip
 * dönerken hayatta kalıyor. Sorgu parametresiyle taşınsaydı kaybolurdu.
 * ============================================================
 */
export async function signInWithGoogleAction(next?: string) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL
  if (!appUrl) {
    return { error: 'Uygulama adresi yapılandırılmamış; Google ile giriş yapılamıyor.' }
  }

  const supabase = await createClient()

  const safeNext = safeInternalPath(next)

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${appUrl.replace(/\/$/, '')}/auth/callback?next=${encodeURIComponent(safeNext)}`,
      // HESAP SEÇİCİ HER ZAMAN AÇILIR. Google tarayıcıda açık olan son
      // hesabı sormadan seçebiliyordu: davete yanlış hesapla girip "Başka
      // hesapla gir" diyen kullanıcı yine aynı hesaba düşüyordu.
      queryParams: { prompt: 'select_account' },
    },
  })

  if (error) return { error: authErrorToTr(error.message) }
  if (!data.url) return { error: 'Google girişi başlatılamadı.' }

  redirect(data.url)
}
