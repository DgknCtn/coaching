// SENTRY'YE GİDEN KAYDIN TEMİZLİĞİ (docs/mobile-plan.md §4.3, §7 · K-12).
//
// Hata kaydı teknik olmalı: kim olduğu, ne yazdığı, hangi öğrenciye
// baktığı gitmez. Kullanıcıların bir kısmı reşit olmayan öğrenci; bu
// yüzden kullanıcı kimliği HİÇ eklenmez (setUser çağrılmaz) ve metinlerde
// e-posta, token, PIN, kimlik numarası maskelenir. Adreslerin sorgu ve
// parça kısmı (?…, #…) atılır; yoldaki kimlikler [id] olur.
//
// Saf fonksiyonlar: Sentry paketine bağlı değil, jest'te doğrudan sınanır
// (tests/sentry-scrub.test.ts).

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
const JWT = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g
const BEARER = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi
const SECRET_FIELD = /\b(pin|password|şifre|sifre|token|secret|anon_key|apikey|api_key)\b(\s*[:=]\s*)("?)[^\s",&]+/gi

/** Serbest metindeki kişisel veri ve sırları maskeler. */
export function scrubText(text: string): string {
  return text
    .replace(JWT, '[token]')
    .replace(BEARER, 'Bearer [token]')
    .replace(EMAIL, '[e-posta]')
    .replace(SECRET_FIELD, '$1$2$3[gizli]')
    .replace(UUID, '[id]')
}

/** Adresin sorgu ve parçasını atar, yoldaki kimlikleri maskeler. */
export function scrubUrl(url: string): string {
  const cut = url.split(/[?#]/)[0]
  return scrubText(cut)
}

type Crumb = {
  category?: string
  message?: string
  // Sentry Breadcrumb.data ile aynı biçim.
  data?: { [key: string]: any }
}

/**
 * Breadcrumb temizliği. Metin girişi (ui.input) tamamen düşer: kullanıcının
 * yazdığı hiçbir şey kayda girmez. Ağ ve gezinme kayıtlarında yalnız
 * temizlenmiş adres kalır; istek/yanıt gövdesi gitmez.
 */
export function scrubBreadcrumb<T extends Crumb>(crumb: T): T | null {
  if (crumb.category === 'ui.input') return null
  const out: T = { ...crumb }
  if (typeof out.message === 'string') out.message = scrubText(out.message)
  if (out.data) {
    const data: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(out.data)) {
      if (key === 'url' || key === 'from' || key === 'to') data[key] = typeof value === 'string' ? scrubUrl(value) : value
      else if (key === 'method' || key === 'status_code' || key === 'reason') data[key] = value
      // Diğer alanlar (gövde, parametre, konsol argümanları) atılır.
    }
    out.data = data
  }
  return out
}

type Evt = {
  user?: unknown
  message?: string
  request?: { url?: string }
  exception?: { values?: { value?: string }[] }
  breadcrumbs?: Crumb[]
  extra?: unknown
}

/** Olay temizliği: kullanıcı, istek gövdesi ve ek alanlar atılır, metinler maskelenir. */
export function scrubEvent<T extends Evt>(event: T): T {
  const out: T = { ...event }
  delete out.user
  delete out.extra
  if (typeof out.message === 'string') out.message = scrubText(out.message)
  if (out.request) out.request = (out.request.url ? { url: scrubUrl(out.request.url) } : {}) as T['request']
  if (out.exception?.values) {
    out.exception = {
      ...out.exception,
      values: out.exception.values.map(v => (typeof v.value === 'string' ? { ...v, value: scrubText(v.value) } : v)),
    } as T['exception']
  }
  if (out.breadcrumbs) {
    out.breadcrumbs = out.breadcrumbs.map(b => scrubBreadcrumb(b)).filter(b => b !== null) as T['breadcrumbs']
  }
  return out
}
