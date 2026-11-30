import { expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { setSessionOutcome } from '../src/services/teacher-sessions'
import { markDayNoteSeen } from '../src/loaders/teacher-today'

const ID = '11111111-1111-4111-8111-111111111111'

it('görüşme sonucu: geçersiz durum reddedilir; iptal nedeni ve denetim kaydı', async () => {
  const rpc = vi.fn().mockResolvedValue({ error: null })
  const db = { rpc } as unknown as SupabaseClient
  expect((await setSessionOutcome(db, 'ws', { studentId: ID, sessionId: ID, status: 'ertelendi' as never })).error).toBeTruthy()
  expect(rpc).not.toHaveBeenCalled()
  expect(await setSessionOutcome(db, 'ws', { studentId: ID, sessionId: ID, status: 'iptal', details: { cancelReason: 'hasta' } })).toEqual({ success: true })
  expect(rpc).toHaveBeenCalledWith('set_session_outcome_v2', expect.objectContaining({ p_session_id: ID, p_status: 'iptal', p_cancel_reason: 'hasta', p_actual_at: null }))
  expect(rpc).toHaveBeenCalledWith('log_audit_event', expect.objectContaining({ p_action: 'session.outcome' }))
})

it('gün notu görüldü: geçersiz kimlik RPC çağırmaz', async () => {
  const rpc = vi.fn().mockResolvedValue({ error: null })
  const db = { rpc } as unknown as SupabaseClient
  expect((await markDayNoteSeen(db, 'x')).error).toBeTruthy()
  expect(rpc).not.toHaveBeenCalled()
  expect(await markDayNoteSeen(db, ID)).toEqual({})
})
