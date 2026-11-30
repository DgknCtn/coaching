// GİRİŞ OLAYLARI — web (yönetim, Hesap Hareketleri) ve mobil Güvenlik
// ekranı için ortak etiketler. Kayıt yalnız sunucuda (lib/auth-audit.ts).

/** Kaydedilen olaylar. Serbest metin değil, sabit liste — SQL'deki CHECK ile aynı. */
export type AuthEventType =
  | 'login.success'
  | 'login.failed'
  | 'login.rate_limited'
  | 'logout'
  | 'password_reset_requested'
  | 'password_changed'
  | 'register'
  | 'session_revoked'

/** Yönetim panelindeki tablo için okunabilir karşılıklar. */
export const AUTH_EVENT_LABEL: Record<string, string> = {
  'login.success': 'Giriş yaptı',
  'login.failed': 'Başarısız giriş denemesi',
  'login.rate_limited': 'Çok fazla deneme — engellendi',
  logout: 'Çıkış yaptı',
  password_reset_requested: 'Şifre sıfırlama istedi',
  password_changed: 'Şifresini değiştirdi',
  register: 'Hesap oluşturdu',
  session_revoked: 'Oturumu sonlandırıldı',
}

/** Bilinmeyen olayda ham anahtarı döner — tablo boş satır göstermez. */
export function authEventLabel(type: string): string {
  return AUTH_EVENT_LABEL[type] ?? type
}
