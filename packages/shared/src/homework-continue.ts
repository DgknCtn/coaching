import { describeUnits } from './work-range'
import type { UnitMode } from './unit-labels'

// "KALDIĞI YERDEN DEVAM" (docs/mobil-ux-plan.md §6.1): kitabın son verilen
// yerinden sonrası, son ödevdeki kadar çalışma. Saf hesap; öğretmen
// yayınlamadan önce değiştirebilir.

export type RecentBook = { bookId: string; lastCount: number }

/** `rows` yeniden eskiye sıralı ödev kalemleri. */
export function recentBooks(rows: readonly { book_id: string | null; homework_batch_id: string }[]): RecentBook[] {
  const books = new Map<string, { batch: string; count: number }>()
  for (const r of rows) {
    if (!r.book_id) continue
    const b = books.get(r.book_id)
    if (!b) books.set(r.book_id, { batch: r.homework_batch_id, count: 1 })
    else if (b.batch === r.homework_batch_id) b.count += 1
  }
  return [...books].map(([bookId, b]) => ({ bookId, lastCount: b.count }))
}

interface Book {
  trackingMode: string
  sections: readonly { title: string; tests: readonly { id: string; orderIndex: number; state: string }[] }[]
}

export function continueFrom(book: Book, count: number): { ids: string[]; what: string } | null {
  const units = book.sections.flatMap(s => s.tests.map(t => ({ ...t, sectionTitle: s.title })))
  const last = units.map(u => u.state !== 'not_assigned').lastIndexOf(true)
  if (last < 0) return null
  const next = units.slice(last + 1, last + 1 + count)
  return next.length ? { ids: next.map(u => u.id), what: describeUnits(next, book.trackingMode as UnitMode) } : null
}
