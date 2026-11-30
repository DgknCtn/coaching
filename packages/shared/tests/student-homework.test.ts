import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  markVideoWatched,
  normalizeStudiedOn,
  revertCompleted,
  submitHomeworkBatch,
  submitHomeworkItem,
} from '../src/services/student-homework'

// Web ve mobilin ortak öğrenci ödev servisi: geçersiz girdi RPC'ye hiç
// gitmez, RPC parametreleri web ile aynı, ham DB hatası kullanıcıya
// sızmaz.

const ID = '11111111-1111-4111-8111-111111111111'

function db(rpcError: { message: string } | null = null, assignment: unknown = { id: ID }) {
  const rpc = vi.fn().mockResolvedValue({ error: rpcError })
  const upsert = vi.fn().mockResolvedValue({ error: null })
  const chain = {
    select: () => chain,
    eq: () => chain,
    maybeSingle: () => Promise.resolve({ data: assignment }),
    upsert,
  }
  return { client: { rpc, from: () => chain } as unknown as SupabaseClient, rpc, upsert }
}

describe('normalizeStudiedOn', () => {
  it('gelecek gün ve bozuk biçim reddedilir', () => {
    expect(normalizeStudiedOn('2999-01-01')).toBeNull()
    expect(normalizeStudiedOn('dün')).toBeNull()
    expect(normalizeStudiedOn('2020-01-01')).toBe('2020-01-01')
    expect(normalizeStudiedOn()).toBeNull()
  })
})

describe('submitHomeworkItem', () => {
  it('geçersiz kimlik RPC çağırmaz', async () => {
    const d = db()
    expect(await submitHomeworkItem(d.client, 'x')).toHaveProperty('error')
    expect(d.rpc).not.toHaveBeenCalled()
  })
  it('web ile aynı RPC ve parametreler', async () => {
    const d = db()
    expect(await submitHomeworkItem(d.client, ID, '2999-01-01')).toEqual({ success: true })
    expect(d.rpc).toHaveBeenCalledWith('submit_homework_item_for_approval', {
      p_homework_item_id: ID,
      p_studied_on: null,
    })
  })
  it('ham DB hatası Türkçe genel mesaja çevrilir', async () => {
    const d = db({ message: 'duplicate key value violates unique constraint "x_pkey"' })
    const res = await submitHomeworkItem(d.client, ID)
    expect(res.error).toBeTruthy()
    expect(res.error).not.toMatch(/duplicate key|pkey/)
  })
})

describe('toplu gönderim ve geri alma', () => {
  it('kitap kimliği isteğe bağlı', async () => {
    const d = db()
    await submitHomeworkBatch(d.client, ID)
    expect(d.rpc).toHaveBeenCalledWith('submit_homework_items_bulk', {
      p_homework_batch_id: ID,
      p_book_id: null,
      p_studied_on: null,
    })
    expect(await submitHomeworkBatch(d.client, ID, 'bozuk')).toHaveProperty('error')
  })
  it('geri alma', async () => {
    const d = db()
    await revertCompleted(d.client, ID)
    expect(d.rpc).toHaveBeenCalledWith('revert_homework_item_completion', { p_homework_item_id: ID })
  })
})

describe('markVideoWatched', () => {
  it('öğrenciye ait olmayan atamaya yazmaz', async () => {
    const d = db(null, null)
    const res = await markVideoWatched(d.client, { workspaceId: ID, studentId: ID }, ID, null)
    expect(res).toEqual({ error: 'Bu kitap sana atanmamış.' })
    expect(d.upsert).not.toHaveBeenCalled()
  })
})
