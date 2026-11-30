'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { authErrorToTr } from '@/lib/auth-errors'
import {
  registerSchema,
  forgotPasswordSchema,
  passwordResetSchema,
  firstIssue,
} from '@/lib/validation'
import { checkRateLimit, rateLimitMessage } from '@/lib/rate-limit'
import { readReferralCode, clearReferralCode, normalizeReferralCode } from '@/lib/referral'
import { logAuthEvent, resolveProfileIdByEmail } from '@/lib/auth-audit'
import { normalizeSignupSource } from '@/lib/signup-source'
import { passwordLogin, unifiedLogin, pinResetRequest } from '@/lib/auth/login-core'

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
  source?: string | null
) {
  const parsed = registerSchema.safeParse({
    fullName,
    email,
    password,
    workspaceName,
    partnerCode,
  })
  if (!parsed.success) return { error: firstIssue(parsed.error) }

  // Otomatik hesap üretimine karşı. Her kayıt bir workspace açtığı için
  // sınırsız kayıt, sınırsız kiracı demek.
  const limit = await checkRateLimit('register', parsed.data.email)
  if (!limit.allowed) return { error: rateLimitMessage(limit.retryAfterSeconds) }

  const supabase = await createClient()

  // Biçim kuralı lib/referral-code.ts'te — middleware ve testler de aynı
  // kuralı kullanıyor. Geçersizse null olur ve çereze düşülür.
  const typedCode = normalizeReferralCode(parsed.data.partnerCode)

  // Ad ve çalışma alanı adı KULLANICI ÜST VERİSİNE yazılır.
  //
  // Neden: e-posta doğrulaması açıldığında signUp oturum DÖNDÜRMEZ, yani
  // create_teacher_workspace'in auth.uid() kontrolü (024) başarısız olur ve
  // workspace kurulamaz. Bu iki bilgi üst veriye konursa, kullanıcı
  // e-postasını doğrulayıp ilk kez giriş yaptığında workspace o anda
  // kurulabilir (app/page.tsx). Doğrulama kapalıyken davranış aynen
  // korunur: oturum hemen geldiği için workspace burada kurulur.
  const { data: authData, error: signUpError } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: parsed.data.fullName,
        // ÖĞRETMEN NİYETİ AÇIKÇA YAZILIR (lib/landing-decision.ts). Alanı
        // olmayan kullanıcı artık otomatik öğretmen yapılmıyor; e-posta
        // doğrulamasından dönen öğretmen bu anahtarla tanınıyor.
        signup_intent: 'teacher',
        workspace_name: parsed.data.workspaceName || null,
        // Elle girilen kod ÜST VERİYE de yazılır: e-posta doğrulaması
        // açıkken workspace burada kurulmuyor, kullanıcı doğrulama
        // dönüşünde app/page.tsx'te kuruluyor. Kod yalnız bu istekte
        // dursaydı o yolculukta kaybolur ve partner hakkını yitirirdi.
        partner_code: typedCode,
        // LANDING ÖLÇÜMÜ (27.11.2026): Vercel Hobby'de özel olay yok;
        // hangi bölümün kayıt getirdiği buradan okunur. Bilinmeyen değer
        // yazılmaz (null).
        signup_source: normalizeSignupSource(source),
      },
    },
  })
  if (signUpError) return { error: authErrorToTr(signUpError.message) }
  if (!authData.user) return { error: 'Kullanıcı oluşturulamadı.' }

  // Oturum yoksa e-posta doğrulaması bekleniyor demektir.
  if (!authData.session) {
    return { needsVerification: true, email: parsed.data.email }
  }

  const { error: rpcError } = await supabase.rpc('create_teacher_workspace', {
    p_auth_user_id: authData.user.id,
    p_full_name: parsed.data.fullName,
    p_email: parsed.data.email,
    p_workspace_name: parsed.data.workspaceName || null,
    // Partner atfı: önce FORMA ELLE GİRİLEN kod, yoksa `?ref=` çerezi.
    //
    // Elle girilen öncelikli çünkü daha yeni ve daha bilinçli bir niyet:
    // kullanıcı aylar önce bir bağlantıya tıklamış olabilir ama kodu şu an
    // yazıyorsa kastettiği odur.
    //
    // Geçersiz kod sunucuda sessizce yok sayılır (059); kullanıcı yanlış
    // bir kod yazdı diye kaydı reddetmek bize müşteri kaybettirir.
    p_partner_code: typedCode ?? (await readReferralCode()),
  })
  if (rpcError) return { error: authErrorToTr(rpcError.message) }

  await logAuthEvent({
    type: 'register',
    profileId: await resolveProfileIdByEmail(supabase, parsed.data.email),
    detail: { method: 'email' },
  })

  // Atıf kullanıldı; çerez silinir. Silinmezse aynı tarayıcıdan açılan
  // ikinci hesap da aynı partnere yazılırdı.
  await clearReferralCode()

  // Kayıttan sonra lisans adımına gidiliyor. ZORUNLU DEĞİL: sayfada
  // "önce ücretsiz deneyeceğim" bağlantısı var (058).
  redirect('/kurulum/odeme')
}

/**
 * Şifre sıfırlama bağlantısı gönderir.
 *
 * Kullanıcı numaralandırmasını (email enumeration) engellemek için sonuç
 * HER DURUMDA aynı: adres kayıtlı olmasa da, Supabase hata dönse de aynı
 * nötr mesaj verilir. Tek istisna hız sınırı — orada kullanıcıya beklemesi
 * gerektiğini söylemek gerçekten yardımcı.
 */
export async function requestPasswordResetAction(email: string) {
  const parsed = forgotPasswordSchema.safeParse({ email })
  if (!parsed.success) return { error: firstIssue(parsed.error) }

  // E-posta bombardımanına karşı. Sınır mesajı kullanıcı numaralandırması
  // yaratmaz: adres kayıtlı olsun olmasın aynı şekilde tetiklenir.
  const limit = await checkRateLimit('passwordReset', parsed.data.email)
  if (!limit.allowed) return { error: rateLimitMessage(limit.retryAfterSeconds) }

  const supabase = await createClient()

  const redirectTo = `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/update-password`
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, { redirectTo })

  if (error && /rate limit|too many/i.test(error.message)) {
    return { error: authErrorToTr(error.message) }
  }

  // KULLANICI NUMARALANDIRMASI BURADA DA GEÇERLİ: kayıt, adres bilinen
  // bir hesaba aitse kimliğiyle, değilse kimliksiz yazılır. Kullanıcıya
  // dönen cevap her iki durumda da aynı kalıyor — denetim kaydı dışarıya
  // hiçbir şey sızdırmıyor, yalnız panele "bu hesap için sıfırlama
  // istendi" bilgisini veriyor.
  await logAuthEvent({
    type: 'password_reset_requested',
    profileId: await resolveProfileIdByEmail(supabase, parsed.data.email),
  })

  return { success: true }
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
