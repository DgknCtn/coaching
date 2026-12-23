import { createServiceClient } from '@/lib/supabase/service'
import { clientIp } from '@/lib/request-ip'
import { reportError } from '@/lib/observability'

// Kimlik akışlarında hız sınırı (050, 068'de sertleştirildi).
//
// Sunucusuz ortamda bellekteki sayaç yalnız o örnekte yaşar; ortak durum
// veritabanında tutulur. Sayma ve sınır kararı tek atomik adımda
// `check_rate_limit` RPC'sinde yapılır — "sor, sonra artır" iki eşzamanlı
// denemenin ikisinin de geçmesine izin verirdi.
//
// ============================================================
// LİMİTLER ARTIK BURADA DEĞİL, VERİTABANINDA (068)
//
// 068'e kadar bu dosya kova anahtarını, üst sınırı ve pencereyi RPC'ye
// PARAMETRE olarak geçiyordu ve RPC anon'a açıktı. İki sonucu vardı:
//
//   a) Saldırgan `p_max_attempts = 1` göndererek sayacı tek çağrıda
//      doldurabiliyordu.
//   b) Anahtar tuzsuz SHA-256 olduğu için tahmin edilebiliyordu: hedefin
//      e-postasını bilen `login:subject:<sha256(email)>` kovasını
//      yeniden üretip HİÇ giriş denemeden o hesabı 15 dakika
//      kilitleyebiliyordu.
//
// Artık eylem ADI gönderiliyor; limitler ve özetleme sunucuda. Özetin
// tuzu veritabanında duruyor ve uygulamaya hiç gelmiyor, yani kova
// anahtarı dışarıdan üretilemiyor.
// ============================================================

/**
 * Eylem başına sınırlar — BELGELEME AMAÇLI.
 *
 * Gerçek değerler `check_rate_limit` fonksiyonunun içindeki CASE
 * bloğunda (068). Buradaki kopya yalnız okuyana ne olduğunu anlatıyor;
 * bir yerde değiştirilirse diğerinin de güncellenmesi gerekir ve
 * migration bunu yorumda söylüyor.
 */
export const RATE_LIMITS = {
  /**
   * Hesap başına (e-posta ya da kullanıcı adı): 15 dakikada 10 deneme.
   * Başarılı girişte ve öğretmen yeni PIN verince sıfırlanır (199), yani
   * pratikte ardışık YANLIŞ denemeleri sayar.
   */
  login: { max: 10, windowSeconds: 15 * 60 },
  /**
   * Giriş, IP başına: 15 dakikada 60. Aynı Wi-Fi'daki sınıf ya da
   * operatörün ortak IP'si (CGNAT) arkasındaki öğrenciler birbirini
   * kilitlemesin diye hesap sınırından ayrı ve geniş (199).
   */
  loginIp: { max: 60, windowSeconds: 15 * 60 },
  /** Otomatik hesap üretimine karşı. Saatte 5 kayıt. */
  register: { max: 5, windowSeconds: 60 * 60 },
  /** E-posta bombardımanına karşı. Saatte 5 sıfırlama isteği. */
  passwordReset: { max: 5, windowSeconds: 60 * 60 },
  /** Davet token'ı tahmine kapalı ama kabul denemesi yine de sınırlı. */
  inviteAccept: { max: 10, windowSeconds: 15 * 60 },
  /** Koç sayfasındaki ön görüşme formu (203). Saatte 5 istek. */
  coachLead: { max: 5, windowSeconds: 60 * 60 },
} as const

export type RateLimitAction = keyof typeof RATE_LIMITS

// IP okuma `lib/request-ip.ts`e TAŞINDI. Giriş denetim kaydı da aynı
// bilgiyi yazıyor; iki kopya, biri düzeltilirken diğerinin eskimesi ve
// hız sınırıyla denetim kaydının farklı IP görmesi demekti.
//
// ÖZETLENMEDEN GÖNDERİLİYOR: özet sunucuda, tuzla alınıyor. Ham IP
// yalnız RPC'nin parametresi olarak gidiyor, tabloya özeti yazılıyor.

export interface RateLimitResult {
  allowed: boolean
  retryAfterSeconds: number
}

/**
 * Sınırı kontrol eder ve sayacı artırır.
 *
 * `subject` verilirse (genelde e-posta) IP'ye ek olarak ONA da ayrı bir
 * sayaç işletilir: tek IP'den çok hesap denemesi de, çok IP'den tek hesaba
 * yüklenmek de yakalanır.
 *
 * AÇIK KALMA KARARI: RPC hata verirse istek ENGELLENMEZ. Sayaç altyapısı
 * bozuk diye kimsenin giriş yapamaması, hız sınırının olmamasından daha
 * kötü bir arıza olurdu. Karar korunuyor ama artık SESSİZ DEĞİL:
 * koruma devreden çıktığında merkezî hata kaydına düşüyor — fark
 * edilmeden aylarca kapalı kalması, açık kalma kararının kendisinden
 * daha tehlikeli.
 */
export async function checkRateLimit(
  action: RateLimitAction,
  subject?: string,
  /** IP kovası için ayrı eylem (giriş: 'loginIp'); verilmezse `action`. */
  ipAction: RateLimitAction = action
): Promise<RateLimitResult> {
  // SERVİS İSTEMCİSİ (Denetim 2026-11 · O-02): check_rate_limit yalnız
  // service_role'e açık (165). Kova anahtarı burada, isteğin kendi
  // IP'sinden kurulur; istemci kovayı seçemez. Anahtar tanımlı değilse
  // (CI/e2e) aşağıdaki açık kalma kuralı geçerli: istek geçirilir ve
  // merkezî hata kaydına düşer.
  let supabase: ReturnType<typeof createServiceClient>
  try {
    supabase = createServiceClient()
  } catch (error) {
    reportError(error, {
      scope: 'rate-limit',
      message: 'Hız sınırı için servis istemcisi kurulamadı; istek geçirildi.',
      action,
    })
    return { allowed: true, retryAfterSeconds: 0 }
  }

  // İki kova: kaynak (IP) ve hedef (e-posta). Ön ek, iki kovanın aynı
  // özete düşmemesi için.
  const buckets: Array<{ action: RateLimitAction; value: string }> = [{ action: ipAction, value: `ip:${await clientIp()}` }]
  if (subject?.trim()) buckets.push({ action, value: subjectKey(subject) })

  let worst: RateLimitResult = { allowed: true, retryAfterSeconds: 0 }

  for (const { action: bucketAction, value } of buckets) {
    const { data, error } = await supabase.rpc('check_rate_limit', {
      p_action: bucketAction,
      p_subject: value,
    })

    if (error) {
      reportError(error, {
        scope: 'rate-limit',
        message: 'Hız sınırı sayacı çalışmadı; istek geçirildi.',
        action,
      })
      continue
    }

    const result = data as { allowed: boolean; retry_after_seconds: number } | null
    if (result && !result.allowed) {
      worst = {
        allowed: false,
        retryAfterSeconds: Math.max(worst.retryAfterSeconds, result.retry_after_seconds ?? 0),
      }
    }
  }

  return worst
}

const subjectKey = (subject: string) => `subject:${subject.trim().toLowerCase()}`

/**
 * Hesabın giriş sayacını sıfırlar (199 · reset_rate_limit, yalnız 'login').
 * Başarılı girişten ve öğretmenin yeni PIN vermesinden sonra çağrılır;
 * yeni PIN'i alan öğrenci 15 dakika beklemesin. Hata girişi bozmaz.
 */
export async function resetLoginRateLimit(subject: string): Promise<void> {
  if (!subject.trim()) return
  try {
    const { error } = await createServiceClient().rpc('reset_rate_limit', { p_action: 'login', p_subject: subjectKey(subject) })
    if (error) reportError(error, { scope: 'rate-limit', message: 'Giriş sayacı sıfırlanamadı.', action: 'login' })
  } catch (error) {
    reportError(error, { scope: 'rate-limit', message: 'Giriş sayacı sıfırlanamadı.', action: 'login' })
  }
}

/** Kullanıcıya gösterilecek metin. Kalan süreyi yuvarlayarak söyler. */
export function rateLimitMessage(retryAfterSeconds: number): string {
  const minutes = Math.ceil(retryAfterSeconds / 60)
  if (minutes <= 1) return 'Çok fazla deneme yapıldı. Lütfen bir dakika sonra tekrar deneyin.'
  return `Çok fazla deneme yapıldı. Lütfen ${minutes} dakika sonra tekrar deneyin.`
}
