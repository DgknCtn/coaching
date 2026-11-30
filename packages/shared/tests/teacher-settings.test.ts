import { expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { openTicket, requestWorkspaceDeletion, updateAccount } from '../src/services/teacher-settings'

const ctx = (role: string) => ({ workspaceId: 'ws', profileId: 'p', role })
const db = () => {
  const rpc = vi.fn().mockResolvedValue({ data: { request_id: 'r1', ticket_id: 't1' }, error: null })
  return { client: { rpc } as unknown as SupabaseClient, rpc }
}

it('silme talebi yalnız çalışma alanı kapsamında (Apple 5.1.1(v), 30 gün)', async () => {
  const d = db()
  expect(await requestWorkspaceDeletion(d.client, ctx('owner'), '  ')).toEqual({ requestId: 'r1' })
  expect(d.rpc).toHaveBeenCalledWith('request_data_deletion', { p_workspace_id: 'ws', p_scope: 'workspace', p_student_id: null, p_reason: null })
})

it('alan adını yalnız sahip değiştirir', async () => {
  const d = db()
  await updateAccount(d.client, ctx('teacher'), 'Ali Koç', 'Yeni Ad')
  expect(d.rpc).not.toHaveBeenCalledWith('rename_workspace', expect.anything())
  await updateAccount(d.client, ctx('owner'), 'Ali Koç', 'Yeni Ad')
  expect(d.rpc).toHaveBeenCalledWith('rename_workspace', { p_workspace_id: 'ws', p_name: 'Yeni Ad' })
})

it('destek talebi sınırları', async () => {
  const d = db()
  expect((await openTicket(d.client, ctx('owner'), 'ab', 'mesaj', 'genel')).error).toBe('Konu 3 ile 200 karakter arasında olmalı.')
  expect(await openTicket(d.client, ctx('owner'), 'Giriş sorunu', 'Öğrenci giremiyor', '')).toEqual({ ticketId: 't1' })
})
