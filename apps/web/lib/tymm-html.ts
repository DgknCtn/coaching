// TYMM SAYFALARINDAN OKUMA (saf; ağ yok). tymm.meb.gov.tr'deki bir
// sınıf sayfası tema bağlantılarını, her tema sayfası da adını, ders
// saatini ve "Öğrenme Çıktıları ve Süreç Bileşenleri" bölümünü taşır.
// Çıktı, yapıştırma kutusunun okuduğu metindir (@iz/shared/tymm-paste):
// bağlantıdan alma ile elle yapıştırma aynı önizleme ve kayıttan geçer.
//
// Sayfa düzeni değişirse burası boş döner ve ekran "okunamadı" der;
// yapıştırma kutusu yedek olarak kalır.

export const TYMM_HOST = 'tymm.meb.gov.tr'

const UNIT_PATH_RE = /^\/[a-z0-9-]+\/unite\/\d{1,6}$/
const COURSE_PATH_RE = /^\/ogretim-programlari\/[a-z0-9-]+\/\d{1,6}$/

/** HTML → görünen metin satırları (betik ve stiller atılır). */
export function htmlLines(html: string): string[] {
  const body = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, '')
  return decodeEntities(body.replace(/<[^>]+>/g, '\n'))
    .split('\n')
    .map(l => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
}

function decodeEntities(s: string): string {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : m
    }
    return named[e.toLowerCase()] ?? m
  })
}

/**
 * Yapıştırılan bağlantıyı denetler. Yalnız TYMM'nin sınıf sayfası
 * (/ogretim-programlari/<ders>/<no>) ya da tek tema sayfası
 * (/<ders>/unite/<no>) kabul edilir; tema sayfasının
 * /ogretim-programlari/ önekli biçimi sitede 500 verdiği için düzeltilir.
 */
export function normalizeTymmUrl(raw: string): { kind: 'course' | 'theme'; url: string } | { error: string } {
  let u: URL
  try {
    u = new URL(raw.trim().replace(/^(?!https?:\/\/)/i, 'https://'))
  } catch {
    return { error: 'Bağlantı okunamadı.' }
  }
  if (u.hostname !== TYMM_HOST) return { error: `Yalnız ${TYMM_HOST} bağlantıları kabul edilir.` }
  const path = u.pathname.replace(/\/+$/, '').replace(/^\/ogretim-programlari(\/[a-z0-9-]+\/unite\/\d+)$/, '$1')
  if (UNIT_PATH_RE.test(path)) return { kind: 'theme', url: `https://${TYMM_HOST}${path}` }
  if (COURSE_PATH_RE.test(path)) return { kind: 'course', url: `https://${TYMM_HOST}${path}` }
  return { error: 'Bu bir sınıf ya da tema sayfası değil. Örnek: tymm.meb.gov.tr/ogretim-programlari/matematik-dersi/12' }
}

/** Sınıf sayfası: başlık ("Matematik Dersi 10.Sınıf"), sınıf ve tema sayfaları. */
export function parseTymmCoursePage(html: string): { title: string | null; grade: number | null; unitUrls: string[] } {
  const title = /<title>([\s\S]*?)<\/title>/i.exec(html)?.[1]
  const heading = title ? decodeEntities(title).split(' - ')[0].replace(/\s+/g, ' ').trim() : null
  const grade = heading ? Number(/(\d{1,2})\s*\.\s*Sınıf/i.exec(heading)?.[1]) || null : null
  const seen = new Set<string>()
  for (const m of html.matchAll(/href="([^"]+)"/g)) {
    const path = m[1].replace(/^https?:\/\/tymm\.meb\.gov\.tr/i, '')
    if (UNIT_PATH_RE.test(path)) seen.add(`https://${TYMM_HOST}${path}`)
  }
  return { title: heading, grade, unitUrls: [...seen] }
}

export interface TymmThemePage {
  ord: number
  name: string
  hours: number | null
  /** Çıktı ve süreç bileşeni satırları, hücre içi kırıklar birleşmiş. */
  lines: string[]
}

/** MEB başlıklarındaki "Ve", "İle" bağlaçları küçük yazılır. */
const tidyName = (s: string) => s.replace(/ (Ve|Veya|İle) /g, (_, w: string) => ` ${w.toLocaleLowerCase('tr')} `)

/** Tek tema sayfası. Okunamazsa null. */
export function parseTymmThemePage(html: string): TymmThemePage | null {
  const L = htmlLines(html)
  const ti = L.findIndex(l => /^\d{1,2}\. Tema:/.test(l))
  if (ti < 0) return null
  const m = /^(\d{1,2})\. Tema:\s*(.+)$/.exec(L[ti])!
  const hi = L.indexOf('Ders Saati', ti)
  const hours = hi > 0 ? Number(L[hi + 1]) || null : null
  const a = L.indexOf('Öğrenme Çıktıları ve Süreç Bileşenleri', ti)
  if (a < 0) return null
  const end = L.indexOf('İçerik Çerçevesi', a)
  const lines: string[] = []
  let cur: string | null = null
  for (const l of L.slice(a + 1, end < 0 ? undefined : end)) {
    if (/^[A-ZÇĞİÖŞÜ]{2,5}\.\d+\.\d+\.\d+\./.test(l) || /^[a-zçğıöşü]\)\s/.test(l)) {
      if (cur) lines.push(cur)
      cur = l
    } else {
      cur = cur ? `${cur} ${l}` : l
    }
  }
  if (cur) lines.push(cur)
  return { ord: Number(m[1]), name: tidyName(m[2].trim()), hours, lines }
}

/** Temalar → yapıştırma kutusunun metni. */
export function themesToPasteText(themes: TymmThemePage[]): string {
  return [...themes]
    .sort((a, b) => a.ord - b.ord)
    .map(t => [`${t.ord}. TEMA: ${t.name}${t.hours !== null ? ` ${t.hours} ders saati` : ''}`, ...t.lines].join('\n'))
    .join('\n\n')
}
