import { printedNumber, type BookMapBook, type BookMapSection } from '@/lib/book-map'

// "Bu kitapta daha önce yapılan var mı?" (Revize 4.0, Parça 3): saf hesap.
// Durum tek bir birim kümesidir; Yok / Yarım / Bitti ondan okunur. Böylece üst
// kutuya yazılan "70-82" gibi baştan başlamayan parça da kaybolmaz.

export type MarkKind = 'none' | 'half' | 'done'

/** Ödevle ya da koçun işlediği günle bitmiş birim gerçek çalışmadır; buradan değişmez. */
const markable = (section: BookMapSection) =>
  section.tests.filter(t => t.state !== 'no_test' && (t.state !== 'completed' || t.previouslyDone))

export function previousWorkUnits(book: BookMapBook): Set<string> {
  return new Set(book.sections.flatMap(s => s.tests.filter(t => t.previouslyDone).map(t => t.id)))
}

export const canMark = (section: BookMapSection) => markable(section).length > 0

/** `upTo`: işaret bölümün başından kesintisizse son numara. */
export function sectionMark(section: BookMapSection, done: ReadonlySet<string>, trackingMode: string): { kind: MarkKind; upTo: number | null } {
  const units = markable(section)
  const count = units.filter(u => done.has(u.id)).length
  if (count === 0) return { kind: 'none', upTo: null }
  if (count === units.length) return { kind: 'done', upTo: null }
  const prefix = units.slice(0, count).every(u => done.has(u.id))
  return { kind: 'half', upTo: prefix ? printedNumber(units[count - 1], trackingMode) : null }
}

export function markSection(
  done: ReadonlySet<string>,
  section: BookMapSection,
  mark: { kind: 'none' | 'done' } | { kind: 'half'; upTo: number },
  trackingMode: string
): Set<string> {
  const next = new Set(done)
  for (const unit of markable(section)) {
    const on = mark.kind === 'done' || (mark.kind === 'half' && printedNumber(unit, trackingMode) <= mark.upTo)
    if (on) next.add(unit.id)
    else next.delete(unit.id)
  }
  return next
}

/** Kaydetmeden önce sonucu göstermek için: işaretliler bitmiş sayılmış kitap. */
export function withPreviousWork(book: BookMapBook, done: ReadonlySet<string>): BookMapBook {
  const sections = book.sections.map(section => {
    const tests = section.tests.map(t => {
      if (done.has(t.id)) return { ...t, state: 'completed' as const, previouslyDone: true }
      return t.previouslyDone ? { ...t, state: 'not_assigned' as const, previouslyDone: false } : t
    })
    return { ...section, tests, completedCount: tests.filter(t => t.state === 'completed').length }
  })
  return { ...book, sections, completedTests: sections.reduce((n, s) => n + s.completedCount, 0) }
}
