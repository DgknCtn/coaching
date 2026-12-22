import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { approveItem, approveSelected, rejectItem, rejectSelected } from '../src/services/teacher-approvals'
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

const row = (id: string, o: { batch?: string; due?: string; student?: string; book?: string; section?: [string, number]; page?: number; at?: string } = {}) => ({
  id,
  submitted_at: o.at ?? '2026-12-20T10:00:00Z',
  studied_on: null,
  homework_batch_id: o.batch ?? 'b1',
  book_id: o.book ?? 'k1',
  homework_batches: { due_date: o.due ?? '2026-12-01', title: 'Hafta', student_id: o.student ?? 's1', students: { full_name: 'Ali' } },
  books: { title: 'Biyoloji', tracking_mode: 'page' },
  book_sections: { title: o.section?.[0] ?? 'Hücre', order_index: o.section?.[1] ?? 1 },
  book_tests: { title: `Sayfa ${o.page ?? 1}`, order_index: o.page ?? 1 },
})

describe('groupApprovals', () => {
  it('onay kuyruğu: öğrenci + kitap tek satır; iki ayrı ödevden gelse de (C4)', () => {
    const g = groupApprovals(
      [
        row('3', { batch: 'b2', page: 10, at: '2026-12-21T10:00:00Z' }),
        row('1', { page: 8, at: '2026-12-19T10:00:00Z' }),
        row('2', { page: 9 }),
        row('4', { book: 'k2', page: 1 }),
        row('5', { student: 's2', page: 1 }),
      ],
      'student'
    )
    expect(g.map(x => [x.key, x.what, x.count])).toEqual([
      ['s1:k1', 'Hücre, sayfa 8–10', 3],
      ['s1:k2', 'Hücre, sayfa 1', 1],
      ['s2:k1', 'Hücre, sayfa 1', 1],
    ])
    // Kalemler kitap sırasında; bekleme süresi EN ESKİ teslimden sayılır.
    expect(g[0].items.map(i => i.id)).toEqual(['1', '2', '3'])
    expect(g[0].submittedAt).toBe('2026-12-19T10:00:00Z')
  })

  it('bir öğrencinin satırları yan yana; sırayı en çok bekleyen iş belirler', () => {
    const g = groupApprovals([row('1', { student: 's2' }), row('2'), row('3', { student: 's2', book: 'k2' })], 'student')
    expect(g.map(x => x.key)).toEqual(['s2:k1', 's2:k2', 's1:k1'])
  })

  it('geciken iş ödev bazında kalır: teslim günleri farklı', () => {
    const g = groupApprovals([row('1'), row('2', { batch: 'b2', due: '2026-12-08' })], 'batch')
    expect(g.map(x => [x.key, x.dueDate])).toEqual([
      ['b1:k1', '2026-12-01'],
      ['b2:k1', '2026-12-08'],
    ])
  })
})

describe('rejectSelected', () => {
  const ids = Array.from({ length: 9 }, (_, i) => `11111111-1111-4111-8111-11111111111${i}`)

  it('hepsi aynı notla geri gönderilir, denetim kaydı tektir', async () => {
    const d = db()
    expect(await rejectSelected(d.client, 'ws', ids, ' tekrar çöz ')).toEqual({ success: true, returned: 9, failed: 0 })
    const rejects = d.rpc.mock.calls.filter(c => c[0] === 'reject_homework_item')
    expect(rejects.map(c => c[1].p_homework_item_id)).toEqual(ids)
    expect(new Set(rejects.map(c => c[1].p_note))).toEqual(new Set(['tekrar çöz']))
    expect(d.rpc.mock.calls.filter(c => c[0] === 'log_audit_event')).toHaveLength(1)
  })

  it('kısmi başarı gizlenmez', async () => {
    const d = db()
    d.rpc.mockImplementation(async (_: string, a: { p_homework_item_id?: string }) =>
      a.p_homework_item_id === ids[0] ? { data: null, error: { message: 'olmadı' } } : { data: null, error: null }
    )
    expect(await rejectSelected(d.client, 'ws', ids.slice(0, 3))).toEqual({ success: true, returned: 2, failed: 1 })
  })

  it('hiçbiri gitmediyse hata; geçersiz seçim RPC çağırmaz', async () => {
    const d = db()
    d.rpc.mockResolvedValue({ data: null, error: { message: 'Permission denied' } })
    expect(await rejectSelected(d.client, 'ws', ids.slice(0, 2))).toHaveProperty('error')
    expect(d.rpc.mock.calls.filter(c => c[0] === 'log_audit_event')).toHaveLength(0)
    const e = db()
    expect((await rejectSelected(e.client, 'ws', [])).error).toBe('En az bir çalışma seçin.')
    expect(await rejectSelected(e.client, 'ws', ids, 'x'.repeat(501))).toHaveProperty('error')
    expect(e.rpc).not.toHaveBeenCalled()
  })
})
