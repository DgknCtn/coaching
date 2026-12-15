import { describe, expect, it } from 'vitest'
import { loadBookMap } from '@iz/shared/book-map'
import { loadOverdueItems, loadPendingApprovals } from '@iz/shared/loaders/teacher-approvals'

// İz Revize 3.0.3 — KİTAP İLERLEMESİ 0 GÖRÜNDÜ.
//
// Veri sağlamdı (Eylül · 3D TYT Matematik: 39 aktif onay) ama Kaynak
// Planı 0/177 gösterdi: öğrencinin bütün kitaplarının onayları tek
// sorguda geliyor, PostgREST 1000 satırda sessizce kesiyordu ve hangi
// kitabın onaylarının düştüğü şansa kalıyordu. Bu sahte istemci, gerçek
// sunucu gibi istek başına en fazla 1000 satır döndürür.

const MAX_ROWS = 1000

type Row = Record<string, unknown>

function fakeSupabase(tables: Record<string, Row[]>) {
  return {
    from(table: string) {
      let range: [number, number] | null = null
      const q = {
        select: () => q,
        eq: () => q,
        in: () => q,
        lt: () => q,
        order: () => q,
        range: (from: number, to: number) => {
          range = [from, to]
          return q
        },
        then(resolve: (v: { data: Row[]; error: null }) => void) {
          const all = tables[table] ?? []
          const [from, to] = range ?? [0, MAX_ROWS - 1]
          resolve({ data: all.slice(from, Math.min(to + 1, from + MAX_ROWS)), error: null })
        },
      }
      return q
    },
  }
}

const tests = (book: string, n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `${book}-t${i}`, title: `${i + 1}. Test`, order_index: i, status: 'active' }))

function assignment(id: string, book: string, n: number) {
  return {
    id,
    book_id: book,
    status: 'active',
    books: {
      id: book,
      title: book,
      tracking_mode: 'test',
      book_parts: [],
      book_sections: [{ id: `${book}-s`, title: 'Bölüm', order_index: 0, status: 'active', book_tests: tests(book, n) }],
    },
  }
}

describe('loadBookMap — 1000 satır sınırı', () => {
  it('onaylar 1000\'i aşsa da her kitabın ilerlemesi tam sayılır', async () => {
    // Önce eski kitabın 1200 onayı (sunucu sırası), en sonda 3D'nin 39 onayı.
    const completions = [
      ...tests('eski', 1200).map(t => ({ book_test_id: t.id })),
      ...tests('3d', 39).map(t => ({ book_test_id: t.id })),
    ]
    const db = fakeSupabase({
      student_book_assignments: [assignment('a-eski', 'eski', 1200), assignment('a-3d', '3d', 177)],
      test_completions: completions,
      homework_items: [],
      student_book_targets: [],
      student_curriculum_items: [],
    })
    const books = await loadBookMap(db as never, { workspaceId: 'w', studentId: 's' })
    const byId = Object.fromEntries(books.map(b => [b.bookId, b]))
    expect(byId['3d'].completedTests).toBe(39)
    expect(byId['3d'].totalTests).toBe(177)
    expect(byId.eski.completedTests).toBe(1200)
  })
})

describe('onay ve gecikme listeleri — 1000 satır sınırı', () => {
  const item = (i: number) => ({
    id: `i${String(i).padStart(5, '0')}`,
    submitted_at: null,
    studied_on: null,
    homework_batch_id: `b${i % 3}`,
    book_id: 'k',
    homework_batches: { due_date: '2026-12-01', title: null, student_id: 's', students: { full_name: 'Ali' } },
    books: { title: 'Kitap', tracking_mode: 'test' },
    book_sections: null,
    book_tests: null,
  })
  const rows = Array.from({ length: 2500 }, (_, i) => item(i))

  it('gecikmiş kalemlerin hepsi sayılır', async () => {
    const groups = await loadOverdueItems(fakeSupabase({ homework_items: rows }) as never, 'w')
    expect(groups.reduce((n, g) => n + g.count, 0)).toBe(2500)
  })

  it('onay bekleyenlerin hepsi sayılır', async () => {
    const groups = await loadPendingApprovals(fakeSupabase({ homework_items: rows }) as never, 'w')
    expect(groups.reduce((n, g) => n + g.count, 0)).toBe(2500)
  })
})
