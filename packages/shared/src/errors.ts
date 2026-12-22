
// ============================================================
// HATA ÇEVİRİSİ VE RAPORLAMA — bilinçli olarak aynı yerde.
//
// Bu üç fonksiyon uygulamanın TEK hata boğaz noktası: 84 çağrı noktasından
// geçiyorlar. Raporlama buraya konuldu çünkü alternatif, 19 ayrı
// actions.ts dosyasına elle log satırı eklemekti — biri unutulduğunda
// sessizce kör kalırdı ve nitekim bugüne kadar HİÇBİRİNDE yoktu:
// server action hataları kullanıcıya çevrilip dönüyor, iz hiçbir yere
// kaydolmuyordu.
//
// Karşılığında bu fonksiyonlar artık saf değil. Kabul edilebilir bir
// takas: çeviri sonucu hâlâ yalnız girdiye bağlı, yan etki yalnız
// gözlemleme. Testlerde raporlama susturulur — orada verilen metinler
// gerçek hata değil, örnek girdidir.
// ============================================================

// Raporlayıcı DIŞARIDAN verilir (paylaşılan paket ortamı okuyamaz ve
// sunucu koduna bağlanamaz): web lib/auth-errors.ts'te kendi merkezî
// hata kaydını bağlar, mobil kendi raporlayıcısını. Verilmezse susar.
//
// `expected`: kullanıcıya özel metni olan olağan durum (yanlış şifre,
// süresi dolmuş davet, RPC'nin Türkçe uyarısı). Arıza değildir; raporlayıcı
// log'a yazar ama hata izleme servisine göndermez.
type Reporter = (error: Error, context: { source: string; expected: boolean }) => void
let reporter: Reporter | null = null

export function setErrorReporter(fn: Reporter | null) {
  reporter = fn
}

function report(source: string, message: string | null | undefined, expected: boolean) {
  if (!reporter || !message) return
  reporter(new Error(message), { source, expected })
}

// Supabase/GoTrue İngilizce hata mesajlarını kullanıcıya uygun Türkçe
// mesajlara çevirir; eşleşme yoksa genel bir mesaj döner (ham DB/auth
// mesajlarını sızdırmamak için).
export function authErrorToTr(message: string): string {
  const known = knownAuthError(message)
  report('auth', message, known !== null)
  return known ?? 'İşlem tamamlanamadı. Lütfen tekrar deneyin.'
}

function knownAuthError(message: string): string | null {
  const m = message.toLowerCase()
  if (m.includes('invalid login credentials')) return 'E-posta veya şifre hatalı.'
  if (m.includes('email not confirmed')) return 'E-posta adresiniz henüz doğrulanmamış.'
  if (m.includes('user already registered') || m.includes('already been registered'))
    return 'Bu e-posta ile zaten bir hesap mevcut.'
  if (m.includes('password should be')) return 'Şifre en az 6 karakter olmalı.'
  if (m.includes('rate limit') || m.includes('too many'))
    return 'Çok fazla deneme yapıldı. Lütfen biraz sonra tekrar deneyin.'
  if (m.includes('captcha')) return 'Doğrulama başarısız. Lütfen tekrar deneyin.'
  return null
}

// Veritabanı/RPC hatalarını kullanıcıya göstermeden önce süzer.
//
// Sorun: Server Action'lar `return { error: error.message }` diyerek ham
// Postgres hatasını ekrana taşıyordu. Bu hem anlaşılmaz ("duplicate key
// value violates unique constraint ..."), hem de tablo/kısıt/fonksiyon
// adlarını ve `Invalid student_book_assignment_id: <uuid>` gibi bir
// kaydın VARLIĞINI doğrulayan bilgileri sızdırıyordu.
//
// Kural: RPC'lerimizin bilinçli olarak Türkçe yazdığı iş kuralı mesajları
// (ör. "Kitap bulunamadı", "Bir bölüm en fazla 1000 sayfa olabilir")
// kullanıcının bugün gördüğü uyarılardır ve AYNEN geçer. Türkçe olmayan
// her şey — yani Postgres'in kendi mesajları ve fonksiyonların İngilizce
// iç hataları — tek bir genel mesaja iner.
const TURKISH_CHARS = /[çğıİöşüÇĞÖŞÜ]/

// Tırnak içine bakılmaz: Postgres geçersiz girdiyi alıntılar, oradaki Türkçe
// harf kullanıcının yazdığından gelir (`invalid input … "Ayşe"`).
const isBusinessRule = (message: string) => TURKISH_CHARS.test(message.replace(/"[^"]*"/g, ''))

export const GENERIC_DB_ERROR = 'İşlem tamamlanamadı. Lütfen tekrar deneyin.'

export function dbErrorToTr(message: string | null | undefined): string {
  report('db', message, !!message && isBusinessRule(message))
  if (!message) return GENERIC_DB_ERROR

  const m = message.toLowerCase()

  // Yetki hatası her katmanda aynı İngilizce metinle geliyor; kullanıcıya
  // ne olduğunu söylemek genel mesajdan daha yardımcı.
  if (m.includes('permission denied')) return 'Bu işlem için yetkiniz yok.'

  // Kasıtlı Türkçe iş kuralı mesajları olduğu gibi gösterilir.
  if (isBusinessRule(message)) return message

  return GENERIC_DB_ERROR
}

// accept_invitation RPC'sinin fırlattığı iş kuralı hatalarını Türkçeleştirir;
// eşleşme yoksa genel bir mesaj döner (ham DB mesajını sızdırmadan).
export function inviteErrorToTr(message: string): string {
  const known = knownInviteError(message)
  report('invite', message, known !== null)
  return known ?? 'Davet kabul edilemedi. Lütfen tekrar deneyin.'
}

function knownInviteError(message: string): string | null {
  const m = message.toLowerCase()
  if (m.includes('already used') || m.includes('invalid'))
    return 'Bu davet geçersiz veya zaten kullanılmış.'
  if (m.includes('expired')) return 'Bu davetin süresi dolmuş.'
  if (m.includes('only be accepted with its link'))
    return 'Bu davet yalnız öğretmeninin gönderdiği linkle kabul edilebilir.'
  if (m.includes('different email'))
    return 'Bu davet farklı bir e-posta adresi için oluşturulmuş.'
  return null
}
