import 'server-only'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { logAuthEvent, resolveProfileIdByEmail } from '@/lib/auth-audit'
import { authErrorToTr } from '@/lib/auth-errors'
import { checkRateLimit, rateLimitMessage } from '@/lib/rate-limit'
import { normalizeReferralCode } from '@/lib/referral'
import { normalizeSignupSource } from '@/lib/signup-source'
import { firstIssue, registerSchema } from '@/lib/validation'

export type RegisterInput = { fullName: string; email: string; password: string; workspaceName?: string; partnerCode?: string }
export type RegisterResult = { ok: false; error: string } | { ok: true; needsVerification: true; email: string } | { ok: true; session: Session }

/** ÖĞRETMEN KAYDI: web formu ile /api/mobile/auth/register aynı kuraldan geçer. */
export async function registerTeacher(
  db: SupabaseClient,
  input: RegisterInput,
  /** partnerCode: çerezdeki kod; elle girilen kod önceliklidir. */
  ctx: { partnerCode: string | null; source?: string | null }
): Promise<RegisterResult> {
  const parsed = registerSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) }

  // Otomatik hesap üretimine karşı. Her kayıt bir workspace açtığı için
  // sınırsız kayıt, sınırsız kiracı demek.
  const limit = await checkRateLimit('register', parsed.data.email)
  if (!limit.allowed) return { ok: false, error: rateLimitMessage(limit.retryAfterSeconds) }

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
  const { data: authData, error: signUpError } = await db.auth.signUp({
    email: input.email,
    password: input.password,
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
        signup_source: normalizeSignupSource(ctx.source),
      },
    },
  })
  if (signUpError) return { ok: false, error: authErrorToTr(signUpError.message) }
  if (!authData.user) return { ok: false, error: 'Kullanıcı oluşturulamadı.' }

  // Oturum yoksa e-posta doğrulaması bekleniyor demektir.
  if (!authData.session) {
    return { ok: true, needsVerification: true, email: parsed.data.email }
  }

  const { error: rpcError } = await db.rpc('create_teacher_workspace', {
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
    p_partner_code: typedCode ?? ctx.partnerCode,
  })
  if (rpcError) return { ok: false, error: authErrorToTr(rpcError.message) }

  await logAuthEvent({
    type: 'register',
    profileId: await resolveProfileIdByEmail(db, parsed.data.email),
    detail: { method: 'email' },
  })

  return { ok: true, session: authData.session }
}
