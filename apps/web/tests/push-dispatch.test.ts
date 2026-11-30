import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { readRepo } from './helpers/repo'

vi.mock('server-only', () => ({}))
import { dispatchPush, isQuietHour } from '@/lib/push/dispatch'

// BİLDİRİM GÖNDERİCİ (F6 · docs/mobile-plan.md §6): tercih, sessiz saat,
// ölü cihaz anahtarı, tekrar deneme. Kuyruk ve tetikleyicilerin yetkisi
// migration'da (170) ve burada.

type Call = { table: string; op: string; payload?: unknown; filters: [string, unknown][] }

function fakeDb(data: Record<string, unknown[]>) {
  const calls: Call[] = []
  const from = (table: string) => {
    const call: Call = { table, op: 'select', filters: [] }
    const q: Record<string, unknown> = {}
    const chain = (name: string) => (col: string, val: unknown) => {
      call.filters.push([`${name}:${col}`, val])
      return q
    }
    Object.assign(q, {
      select: () => q,
      update: (p: unknown) => ((call.op = 'update'), (call.payload = p), q),
      delete: () => ((call.op = 'delete'), q),
      is: chain('is'),
      lte: chain('lte'),
      lt: chain('lt'),
      eq: chain('eq'),
      in: chain('in'),
      order: () => q,
      limit: () => q,
      then: (resolve: (v: unknown) => void) => {
        calls.push(call)
        resolve({ data: call.op === 'select' ? (data[table] ?? []) : null, error: null })
      },
    })
    return q
  }
  return { db: { from } as unknown as SupabaseClient, calls }
}

const NOON = new Date('2026-12-01T09:00:00Z') // İstanbul 12:00

describe('bildirim gönderici', () => {
  it('sessiz saatlerde (İstanbul 22:00–08:00) göndermez', async () => {
    expect(isQuietHour(new Date('2026-12-01T20:30:00Z'))).toBe(true) // 23:30
    expect(isQuietHour(new Date('2026-12-01T04:59:00Z'))).toBe(true) // 07:59
    expect(isQuietHour(NOON)).toBe(false)
    const { db } = fakeDb({ notification_outbox: [{ id: 1 }] })
    const fetchImpl = vi.fn()
    expect((await dispatchPush(db, { now: new Date('2026-12-01T20:30:00Z'), fetchImpl })).skipped).toBe('quiet')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('tercihi kapalı olana ve cihazı olmayana göndermez; ölü anahtarı siler; başarısızı tekrar dener', async () => {
    const { db, calls } = fakeDb({
      notification_outbox: [
        { id: 1, event: 'homework_published', recipient_profile_id: 'ogrenci', title: 'Yeni ödev', body: 'b', route: '/odevler', attempts: 0 },
        { id: 2, event: 'homework_submitted', recipient_profile_id: 'kapali', title: 't', body: 'b', route: null, attempts: 0 },
        { id: 3, event: 'support_reply', recipient_profile_id: 'cihazsiz', title: 't', body: 'b', route: null, attempts: 0 },
        { id: 4, event: 'payment_notice', recipient_profile_id: 'hatali', title: 't', body: 'b', route: null, attempts: 2 },
      ],
      push_tokens: [
        { profile_id: 'ogrenci', expo_token: 'ExponentPushToken[iyi]' },
        { profile_id: 'ogrenci', expo_token: 'ExponentPushToken[olu]' },
        { profile_id: 'kapali', expo_token: 'ExponentPushToken[k]' },
        { profile_id: 'hatali', expo_token: 'ExponentPushToken[h]' },
      ],
      notification_preferences: [{ profile_id: 'kapali', event: 'homework_submitted' }],
    })
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          { status: 'ok' },
          { status: 'error', details: { error: 'DeviceNotRegistered' } },
          { status: 'error', message: 'MessageRateExceeded' },
        ],
      }),
    })
    const s = await dispatchPush(db, { now: NOON, fetchImpl: fetchImpl as unknown as typeof fetch })
    expect(s).toMatchObject({ rows: 4, sent: 1, disabled: 1, noDevice: 1, failed: 1 })

    const sent = JSON.parse(fetchImpl.mock.calls[0][1].body as string)
    expect(sent.map((m: { to: string }) => m.to)).toEqual(['ExponentPushToken[iyi]', 'ExponentPushToken[olu]', 'ExponentPushToken[h]'])
    expect(sent[0]).toMatchObject({ channelId: 'odevler', data: { route: '/odevler' } })

    const deleted = calls.find(c => c.table === 'push_tokens' && c.op === 'delete')
    expect(deleted?.filters).toContainEqual(['in:expo_token', ['ExponentPushToken[olu]']])
    const retry = calls.find(c => c.op === 'update' && c.filters.some(f => f[0] === 'eq:id' && f[1] === 4))
    expect(retry?.payload).toMatchObject({ attempts: 3 })
  })
})

describe('bildirim migration\'ları', () => {
  const outbox = readRepo('supabase/migrations/170_notification_outbox.sql')
  const tokens = readRepo('supabase/migrations/168_push_tokens.sql')
  it('kuyruk yalnız servis rolüne açık; istemci yazamaz', () => {
    expect(outbox).toMatch(/REVOKE ALL ON public\.notification_outbox FROM PUBLIC, anon, authenticated;/)
    expect(outbox).not.toMatch(/GRANT[^;]*notification_outbox[^;]*\b(authenticated|anon)\b/)
  })
  it('cihaz anahtarını istemci doğrudan yazamaz; sahip oturumdan gelir', () => {
    expect(tokens).not.toMatch(/GRANT[^;]*(INSERT|UPDATE)[^;]*push_tokens[^;]*authenticated/)
    expect(tokens).toMatch(/v_profile UUID := public\.current_profile_id\(\)/)
  })
  it('kilit ekranı metninde soyadı yok: yalnız ilk ad', () => {
    expect(outbox).toMatch(/split_part\(trim\(s\.full_name\), ' ', 1\)/)
    expect(outbox).not.toMatch(/\|\| *s\.full_name|\|\| *full_name/)
  })
  it('sır depoda değil, Vault\'ta', () => {
    const cron = readRepo('supabase/migrations/171_push_dispatch_cron.sql')
    expect(cron).toMatch(/vault\.decrypted_secrets WHERE name = 'push_dispatch_secret'/)
    expect(cron).not.toMatch(/Bearer [A-Fa-f0-9]{32,}/)
  })
})
