import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { addPersonalItem, setDayNote, setPlanDates, submitWorkItems } from '../src/services/student-haftam'

// Haftam servisi: tarih aktif haftanın penceresinde olmalı (sunucu/servis
// tarafında, istemciye güvenilmez); boş not siler; liste doğrulanır.

const ctx = { studentId: 'st', workspaceId: 'ws' }
const ID = '11111111-1111-4111-8111-111111111111'

function db(flow: { starts_at: string; due_at: string } | null) {
  const rpc = vi.fn().mockResolvedValue({ data: { submitted_count: 2 }, error: null })
  const del = vi.fn()
  const upsert = vi.fn().mockResolvedValue({ error: null })
  const chain: Record<string, unknown> = {}
  Object.assign(chain, {
    select: () => chain,
    eq: () => chain,
    order: () => chain,
    limit: () => chain,
    maybeSingle: () => Promise.resolve({ data: flow }),
    delete: () => {
      del()
      return { eq: () => ({ eq: () => Promise.resolve({ error: null }) }) }
    },
    upsert,
    insert: vi.fn().mockResolvedValue({ error: null }),
  })
  return { client: { rpc, from: () => chain } as unknown as SupabaseClient, rpc, del, upsert }
}

const FLOW = { starts_at: '2026-12-01T06:00:00Z', due_at: '2026-12-07T18:00:00Z' }

describe('setPlanDates', () => {
  it('hafta dışındaki güne konmaz, RPC çağrılmaz', async () => {
    const d = db(FLOW)
    expect(await setPlanDates(d.client, ctx, [ID], '2026-12-20')).toEqual({ error: 'Bu gün çalışma haftanın dışında.' })
    expect(d.rpc).not.toHaveBeenCalled()
  })
  it('açık hafta yoksa planlanamaz', async () => {
    const d = db(null)
    expect(await setPlanDates(d.client, ctx, [ID], '2026-12-02')).toEqual({ error: 'Şu an açık bir çalışma haftan yok.' })
  })
  it('plandan çıkarma pencere istemez', async () => {
    const d = db(null)
    expect(await setPlanDates(d.client, ctx, [ID], null)).toEqual({ success: true })
    expect(d.rpc).toHaveBeenCalledWith('set_homework_items_plan_date', { p_homework_item_ids: [ID], p_date: null })
  })
  it('geçersiz liste reddedilir', async () => {
    const d = db(FLOW)
    expect(await setPlanDates(d.client, ctx, ['x'], null)).toEqual({ error: 'Geçersiz çalışma listesi.' })
  })
})

describe('notlar ve kişisel alan', () => {
  it('boş gün notu siler, yazmaz', async () => {
    const d = db(FLOW)
    expect(await setDayNote(d.client, ctx, '2026-12-02', '   ')).toEqual({ success: true })
    expect(d.del).toHaveBeenCalled()
    expect(d.upsert).not.toHaveBeenCalled()
  })
  it('boş kişisel madde eklenmez', async () => {
    const d = db(FLOW)
    expect(await addPersonalItem(d.client, ctx, '2026-12-02', ' ')).toEqual({ error: 'Madde metni boş olamaz.' })
  })
})

it('teslim sayısı RPC sonucundan', async () => {
  const d = db(FLOW)
  expect(await submitWorkItems(d.client, [ID, ID])).toEqual({ success: true, count: 2 })
})
