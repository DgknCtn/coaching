// HATA KAYDINDA KİŞİSEL VERİ MASKESİ (docs/mobile-plan.md §4.3, §7 · K-12).
//
// Web ve mobil aynı maskeyi kullanır; birine eklenen kural diğerinde
// unutulmasın. Hata metinleri teknik olmalı: kim olduğu, ne yazdığı, hangi
// öğrenciye baktığı gitmez. Kullanıcıların bir kısmı reşit değil.
//
// Saf metin fonksiyonları; Sentry paketine bağlı değil. Geriye bakan ifade
// (lookbehind) KULLANILMAZ: iOS 16.4 öncesi Safari'de dosyanın tamamı
// yüklenemez, yani uygulama hiç açılmaz.

const EMAIL = /[A-Z0-9._%+-]+(?:@|%40)[A-Z0-9.-]+\.[A-Z]{2,}/gi
const JWT = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g
const BEARER = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi
const SECRET_FIELD = /((?:pin|password|şifre|sifre|token|secret|anon_key|api_?key)"?\s*[:=]\s*"?)[^\s",&}]+/gi
const PHONE = /(^|[^\w.])(?:\+?90[ -]?|0[ -]?)?5\d{2}[ -]?\d{3}[ -]?\d{2}[ -]?\d{2}(?!\w)/g
/** Davet bağlantısındaki kod, hesabı olmayan birini içeri alır. */
const INVITE_CODE = /(\/invite\/)[^\s/?#"')]+/gi
/** Postgres geçersiz girdiyi `…: "girdi"` biçiminde alıntılar; tablo ve kısıt adlarında iki nokta yoktur. */
const QUOTED_INPUT = /: "[^"]*"/g
/** JSON.parse hatası, çözemediği metnin bir parçasını alıntılar. */
const JSON_ERROR = /not valid JSON|JSON Parse error/i

/** Daha uzunu hata mesajı değil, gövde dökümüdür. */
const MAX_LENGTH = 2000

/** Serbest metindeki kişisel veri ve sırları maskeler. */
export function scrubText(text: string): string {
  let out = text.slice(0, MAX_LENGTH)
  if (JSON_ERROR.test(out)) out = out.replace(/"[\s\S]*"/, '"[metin]"')
  return out
    .replace(JWT, '[token]')
    .replace(BEARER, 'Bearer [token]')
    .replace(EMAIL, '[e-posta]')
    .replace(INVITE_CODE, '$1[kod]')
    .replace(UUID, '[id]')
    .replace(PHONE, '$1[telefon]')
    .replace(QUOTED_INPUT, ': "[metin]"')
    .replace(SECRET_FIELD, '$1[gizli]')
}

/** Adresin sorgu ve parçasını atar, yoldaki kimlikleri maskeler. */
export function scrubUrl(url: string): string {
  return scrubText(url.split(/[?#]/)[0])
}
