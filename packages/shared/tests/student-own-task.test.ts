import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { addOwnTask } from '../src/services/student-haftam'

// Öğrencinin kendine eklediği çalışma: hangi gün açıkken "+" denildiyse o
// güne girer. Güne konamazsa çalışma yine eklenmiştir; hata denmez.

const TASK = '11111111-1111-4111-8111-111111111111'
const SCOPE = '22222222-2222-4222-8222-222222222222'
const ctx = { studentId: 's1', workspaceId: 'w1' }
const input = { scopeId: SCOPE, kind: 'gorev' as const, title: 'Okul notlarını tekrar et' }

function db(flow: { starts_at: string; due_at: string } | null) {
  const rpc = vi.fn(async (name: string, _args: Record<string, unknown>) => ({ data: name === 'create_academic_task' ? TASK : null, error: null }))
  const chain: Record<string, unknown> = {}
  for (const m of ['select', 'eq']) chain[m] = () => chain
  chain.maybeSingle = async () => ({ data: flow, error: null })
  return { rpc, client: { rpc, from: () => chain } as unknown as SupabaseClient }
}

describe('addOwnTask', () => {
  it('gün verilince çalışma o güne konur', async () => {
    const { rpc, client } = db({ starts_at: '2026-12-21T06:00:00Z', due_at: '2026-12-27T17:00:00Z' })
    expect(await addOwnTask(client, ctx, { ...input, plannedForDate: '2026-12-23' })).toEqual({ success: true })
    expect(rpc).toHaveBeenLastCalledWith('set_academic_task_plan_date', { p_task_id: TASK, p_date: '2026-12-23' })
  })

  it('gün verilmezse yalnız eklenir', async () => {
    const { rpc, client } = db(null)
    expect(await addOwnTask(client, ctx, input)).toEqual({ success: true })
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it('gün haftanın dışındaysa çalışma günsüz kalır, ekleme başarılıdır', async () => {
    const { rpc, client } = db({ starts_at: '2026-12-21T06:00:00Z', due_at: '2026-12-22T17:00:00Z' })
    expect(await addOwnTask(client, ctx, { ...input, plannedForDate: '2026-12-23' })).toEqual({ success: true })
    expect(rpc).toHaveBeenCalledTimes(1)
  })
})
