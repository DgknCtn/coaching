import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadHaftamView } from '../src/loaders/haftam'

// HAFTANIN İZİ yükleyiciden hazır gelir: web ve mobil aynı günleri çizer.

const item = (id: string, planned: string | null, submitted: string | null) => ({
  id,
  status: submitted ? 'submitted' : 'pending',
  submitted_at: submitted,
  rejected_at: null,
  planned_for_date: planned,
  teacher_note: null,
  homework_batches: { id: 'b', title: 'Ödev', created_at: '2026-12-21T06:00:00Z' },
  books: { id: 'k', title: 'Paragraf' },
  book_sections: { id: 's', title: 'Bölüm', order_index: 1 },
  book_tests: { title: `${id}. Test`, order_index: 1, page_start: null },
})

/** Tablo başına sabit yanıt; her zincir adımı kendini döndürür. */
function fakeDb(tables: Record<string, unknown>): SupabaseClient {
  return {
    from: (table: string) => {
      const chain: Record<string, unknown> = {}
      for (const m of ['select', 'eq', 'neq', 'in', 'not', 'gte', 'lte', 'order', 'maybeSingle', 'limit']) chain[m] = () => chain
      chain.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: tables[table] ?? [], error: null }).then(ok)
      return chain
    },
  } as unknown as SupabaseClient
}

describe('loadHaftamView', () => {
  it('izin günleri: planlanan güne sayılır, günü seçilmeden gönderilen gönderildiği güne', async () => {
    const view = await loadHaftamView(
      fakeDb({
        weekly_flows: { id: 'f', starts_at: '2026-12-21T06:00:00Z', due_at: '2026-12-24T17:00:00Z', due_source: 'anchor' },
        homework_items: [
          item('1', '2026-12-21', '2026-12-21T15:00:00Z'),
          item('2', '2026-12-21', null),
          // İstanbul'da 23 Aralık 00:30: gün UTC'ye göre değil yerel takvime göre.
          item('3', null, '2026-12-22T21:30:00Z'),
          item('4', null, null),
        ],
      }),
      { studentId: 's1', workspaceId: 'w1' },
      new Date('2026-12-23T09:00:00Z')
    )
    expect(view?.trail).toEqual([
      { date: '2026-12-21', total: 2, done: 1 },
      { date: '2026-12-22', total: 0, done: 0 },
      { date: '2026-12-23', total: 1, done: 1 },
      { date: '2026-12-24', total: 0, done: 0 },
    ])
  })
})
