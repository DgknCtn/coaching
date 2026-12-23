import { expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
vi.mock('../src/book-map', () => ({ loadBookMap: async () => [] }))
import { loadHomeworkNew } from '../src/loaders/homework-new'

function fakeDb(batches: { data: unknown; error: unknown }): SupabaseClient {
  const from = (table: string) => {
    const result = table === 'homework_batches' ? batches : { data: ['weekly_flows', 'academic_terms'].includes(table) ? null : [], error: null }
    const q: Record<string, unknown> = { then: (ok: (r: unknown) => unknown) => Promise.resolve(result).then(ok) }
    for (const m of ['select', 'eq', 'neq', 'gt', 'order', 'limit', 'maybeSingle']) q[m] = () => q
    return q
  }
  return { from } as unknown as SupabaseClient
}
const ctx = { workspaceId: 'w', studentId: 's' }

it('son verilen kitaplar, yeniden eskiye', async () => {
  const data = [
    { id: '2', homework_items: [{ book_id: 'b' }, { book_id: 'b' }] },
    { id: '1', homework_items: [{ book_id: 'a' }] },
  ]
  expect((await loadHomeworkNew(fakeDb({ data, error: null }), ctx)).recent).toEqual([
    { bookId: 'b', lastCount: 2 },
    { bookId: 'a', lastCount: 1 },
  ])
})
it('öneri okunamazsa ödev yine verilebilir', async () => {
  expect((await loadHomeworkNew(fakeDb({ data: null, error: { message: 'x' } }), ctx)).recent).toEqual([])
})
