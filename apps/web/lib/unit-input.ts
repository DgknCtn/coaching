import { printedNumber, type BookMapBook, type BookMapSection, type BookMapTest } from '@/lib/book-map'
import { formatRanges, rangesFromPages } from '@/lib/page-ranges'

/**
 * SAYFA / TEST KUTUSU (Revize 4.0, madde 20-21).
 *
 * Koç kitapta basılı numarayı yazar, bölümü İZ bulur: "2-26, 28-45".
 * Numara kitapta bir kez geçiyorsa konu gerekmez. Birden çok yerde geçiyorsa
 * (her konu 1'den başlar, fasiküllerde sayfa baştan başlar) konu da yazılır:
 * "Eşkenar 1-5". Yine de belirsizse tahmin edilmez, sorulur.
 */
export type UnitInputResult =
  | { kind: 'empty' }
  | { kind: 'ok'; unitIds: string[] }
  | { kind: 'error'; message: string }
  | { kind: 'ask'; options: { sectionId: string; label: string }[] }

type Unit = BookMapTest & { no: number; section: BookMapSection }
/** Numaraların baştan başlamadığı ardışık bölümler: içinde her numara tektir. */
type Run = Unit[]

function runsOf(book: BookMapBook): Run[] {
  const runs: Run[] = []
  let last = Infinity
  for (const section of book.sections) {
    const units = section.tests
      .filter(t => t.state !== 'no_test')
      .map(t => ({ ...t, no: printedNumber(t, book.trackingMode), section }))
    if (units.length === 0) continue
    if (Math.min(...units.map(u => u.no)) <= last) runs.push([])
    runs[runs.length - 1].push(...units)
    last = Math.max(...units.map(u => u.no))
  }
  return runs
}

const plain = (s: string) =>
  s
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const fullTitle = (s: BookMapSection) => [s.partTitle, s.parentTitle, s.title].filter(Boolean).join(' ')

/** Tam ad, sonra tam kelime, sonra kelime başı: "Kümeler" yazılınca aynı adlı
 *  konu "Kümeler, Kartezyen Çarpım"ın önüne geçer; "B1" yalnız B1'dir. */
function sectionsNamed(book: BookMapBook, name: string): BookMapSection[] {
  const query = plain(name)
  if (!query) return []
  const all = book.sections.filter(s => s.tests.length > 0)
  const exact = all.filter(s => plain(s.title) === query || plain(fullTitle(s)) === query)
  if (exact.length) return exact
  const words = query.split(' ')
  const titleWords = (s: BookMapSection) => plain(fullTitle(s)).split(' ')
  const whole = all.filter(s => words.every(w => titleWords(s).includes(w)))
  if (whole.length) return whole
  return all.filter(s => words.every(w => titleWords(s).some(t => t.startsWith(w))))
}

const RANGE = /(?:^|\s)(\d+)(?:\s*[-–—]\s*(\d+))?\.?$/

interface Segment {
  name: string
  from: number | null
  to: number | null
}

/** Virgül hem aralıkları hem (nadiren) konu adını böler: numarayla bitmeyen ve
 *  kendi başına bir konuya uymayan parça sonrakinin adına katılır. */
function segmentsOf(book: BookMapBook, input: string): Segment[] {
  const out: Segment[] = []
  let carry = ''
  const parts = input.replace(/\b(sf\.?|sayfa|test)(?=\s*\d)/gi, ' ').split(/[,;]/)
  parts.forEach((raw, i) => {
    const text = (carry ? `${carry}, ${raw.trim()}` : raw).trim()
    if (!text) return
    const m = text.match(RANGE)
    const name = m ? text.slice(0, m.index).trim() : text
    if (!m && i < parts.length - 1 && sectionsNamed(book, `${text}, ${parts[i + 1].replace(RANGE, '')}`).length > 0) {
      carry = text
      return
    }
    carry = ''
    out.push({ name, from: m ? Number(m[1]) : null, to: m ? Number(m[2] ?? m[1]) : null })
  })
  if (carry) out.push({ name: carry, from: null, to: null })
  return out
}

/** `chosenSectionId`: "hangi konu?" sorusunun yanıtı; adsız aralıklara uygulanır. */
export function parseUnitInput(input: string, book: BookMapBook, chosenSectionId?: string): UnitInputResult {
  const segments = segmentsOf(book, input)
  if (segments.length === 0) return { kind: 'empty' }
  const runs = runsOf(book)
  const picked: string[] = []
  let current: BookMapSection | null = null

  for (const { name, from, to } of segments) {
    if (from !== null && to! < from) return { kind: 'error', message: `${from}-${to}: ilk numara sondan büyük.` }
    const has = (u: Unit) => from === null || (u.no >= from && u.no <= to!)
    const label = from === to ? String(from) : `${from}-${to}`

    if (name) {
      const named = sectionsNamed(book, name)
      if (named.length === 0) return { kind: 'error', message: `“${name}” adlı konu bulunamadı.` }
      const hits = named.filter(s => runs.flat().some(u => u.section === s && has(u)))
      if (hits.length === 0) return { kind: 'error', message: `“${named[0].title}” içinde ${label} yok.` }
      const chosen: BookMapSection | undefined = hits.length === 1 ? hits[0] : hits.find(s => s.id === chosenSectionId)
      if (!chosen) return ask(hits)
      current = chosen
    }

    const pool: Unit[][] = current ? [runs.flat().filter(u => u.section === current)] : runs
    const matches = pool.map(run => run.filter(has)).filter(m => m.length > 0)
    if (matches.length === 0) return { kind: 'error', message: `Bu kitapta ${label} yok.` }
    const most = Math.max(...matches.map(m => m.length))
    const best = matches.filter(m => m.length === most)
    const hit = best.length === 1 ? best[0] : best.find(m => m.some(u => u.section.id === chosenSectionId))
    if (!hit) return ask(best.map(m => m[0].section))
    picked.push(...hit.map(u => u.id))
  }
  return { kind: 'ok', unitIds: [...new Set(picked)] }
}

function ask(sections: BookMapSection[]): UnitInputResult {
  return {
    kind: 'ask',
    options: sections.map(s => ({ sectionId: s.id, label: s.partTitle ? `${s.partTitle} · ${s.title}` : s.title })),
  }
}

/** Seçimin kutudaki yazılışı; parseUnitInput aynı seçimi geri verir. */
export function describeSelection(book: BookMapBook, selected: ReadonlySet<string>): string {
  const runs = runsOf(book)
  const text = (units: Unit[], within: Unit[]) => {
    // Kitapta hiç olmayan numara (bölüm arası boş sayfa) aralığı bölmez.
    const order = within.map(u => u.no).sort((a, b) => a - b)
    const position = new Map(order.map((no, i) => [no, i + 1]))
    return formatRanges(
      rangesFromPages(units.map(u => position.get(u.no)!)).map(r => ({ start: order[r.start - 1], end: order[r.end - 1] }))
    )
  }
  if (runs.length === 1) return text(runs[0].filter(u => selected.has(u.id)), runs[0])
  return book.sections
    .map(section => {
      const all = runs.flat().filter(u => u.section === section)
      const units = all.filter(u => selected.has(u.id))
      return units.length ? `${section.title} ${text(units, all)}` : null
    })
    .filter(Boolean)
    .join(', ')
}

/** "T1 |B1· Dik Üçgende Trigonometri" → "T1 B1"; kısa kodu olmayan ad için null. */
export function sectionShortLabel(title: string): string | null {
  const m = title.match(/^\s*([A-ZÇĞİÖŞÜ]{1,2}\d{1,2})\s*\|?\s*([A-ZÇĞİÖŞÜ]{1,2}\d{1,2})?\s*(?:[·:.|–-]|\s|$)/)
  return m ? [m[1], m[2]].filter(Boolean).join(' ') : null
}
