import { expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { approveItem, approveSelected, rejectItem } from '../src/services/teacher-approvals'
import { groupApprovals } from '../src/loaders/teacher-approvals'

const ID = '11111111-1111-4111-8111-111111111111'

function db(data: unknown = null) {
  const rpc = vi.fn().mockResolvedValue({ data, error: null })
  return { client: { rpc } as unknown as SupabaseClient, rpc }
}

it('onay ve iade denetim kaydına yazılır; geçersiz kimlik RPC çağırmaz', async () => {
  const d = db()
  expect(await approveItem(d.client, 'ws', 'x')).toHaveProperty('error')
  expect(d.rpc).not.toHaveBeenCalled()
  await approveItem(d.client, 'ws', ID)
  expect(d.rpc).toHaveBeenCalledWith('approve_homework_item', { p_homework_item_id: ID })
  expect(d.rpc).toHaveBeenCalledWith('log_audit_event', expect.objectContaining({ p_action: 'homework.approve' }))
  await rejectItem(d.client, 'ws', ID, ' tekrar çöz ')
  expect(d.rpc).toHaveBeenCalledWith('reject_homework_item', { p_homework_item_id: ID, p_note: 'tekrar çöz' })
})

it('seçili onay: boş liste reddedilir, onaylanan sayı döner', async () => {
  const d = db({ approved: 2 })
  expect((await approveSelected(d.client, [])).error).toBe('En az bir çalışma seçin.')
  expect(await approveSelected(d.client, [ID, ID])).toEqual({ success: true, approved: 2 })
})

it('gruplama: aynı ödev + kitap tek grup', () => {
  const row = (id: string, book: string) => ({
    id,
    submitted_at: null,
    studied_on: null,
    homework_batch_id: 'b1',
    book_id: book,
    homework_batches: { due_date: '2026-12-01', title: 'Hafta', student_id: 's', students: { full_name: 'Ali' } },
    books: { title: 'Kitap', tracking_mode: 'test' },
    book_sections: null,
    book_tests: null,
  })
  const g = groupApprovals([row('1', 'k1'), row('2', 'k1'), row('3', 'k2')])
  expect(g.map(x => x.count)).toEqual([2, 1])
  expect(g[0].studentName).toBe('Ali')
})
