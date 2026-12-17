import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { REPO_ROOT, readRepo } from './helpers/repo'

vi.mock('server-only', () => ({}))
import { DAILY_CAP, DEFAULT_QUIET, EVENT_CATEGORY, EVENT_CHANNEL, dispatchPush, isQuietHour, quietEndsAt } from '@/lib/push/dispatch'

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
      gte: chain('gte'),
      eq: chain('eq'),
      in: chain('in'),
      order: () => q,
      limit: () => q,
      then: (resolve: (v: unknown) => void) => {
        calls.push(call)
        // Son 24 saat sayımı (gte:sent_at) ayrı veri kümesinden.
        const recent = call.filters.some(f => f[0] === 'gte:sent_at')
        resolve({ data: call.op === 'select' ? (data[recent ? `${table}:recent` : table] ?? []) : null, error: null })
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

describe('kişiye göre sessiz saat (197)', () => {
  it('pencerenin bitişi: İstanbul end:00, now sonrasındaki ilk', () => {
    // 22:30 İstanbul → ertesi sabah 08:00 İstanbul = 05:00Z
    expect(quietEndsAt(new Date('2026-12-01T19:30:00Z'), DEFAULT_QUIET).toISOString()).toBe('2026-12-02T05:00:00.000Z')
    // 07:10 İstanbul → aynı gün 08:00
    expect(quietEndsAt(new Date('2026-12-02T04:10:00Z'), DEFAULT_QUIET).toISOString()).toBe('2026-12-02T05:00:00.000Z')
  })

  it('22:30: varsayılan alıcı ertelenir, 23–06 seçen öğrenciye gönderilir', async () => {
    const { db, calls } = fakeDb({
      notification_outbox: [
        { id: 1, event: 'homework_reviewed', recipient_profile_id: 'varsayilan', title: 't', body: 'b', route: null, attempts: 0, expires_at: null },
        { id: 2, event: 'homework_reviewed', recipient_profile_id: 'gec', title: 't', body: 'b', route: null, attempts: 0, expires_at: null },
      ],
      notification_settings: [{ profile_id: 'gec', quiet_start: 23, quiet_end: 6 }],
      push_tokens: [
        { profile_id: 'varsayilan', expo_token: 'ExponentPushToken[v]' },
        { profile_id: 'gec', expo_token: 'ExponentPushToken[g]' },
      ],
    })
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: [{ status: 'ok' }] }) })
    const s = await dispatchPush(db, { now: new Date('2026-12-01T19:30:00Z'), fetchImpl: fetchImpl as unknown as typeof fetch })
    expect(s).toMatchObject({ sent: 1, deferred: 1 })
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body as string).map((m: { to: string }) => m.to)).toEqual(['ExponentPushToken[g]'])
    const deferred = calls.find(c => c.op === 'update' && (c.payload as { send_after?: string })?.send_after)
    expect(deferred).toMatchObject({ payload: { send_after: '2026-12-02T05:00:00.000Z' } })
    expect(deferred?.filters).toContainEqual(['in:id', [1]])
    // Ertelenen satır "gönderildi" işaretlenmez.
    expect(calls.some(c => c.op === 'update' && (c.payload as { sent_at?: string })?.sent_at && c.filters.some(f => f[0] === 'in:id' && (f[1] as number[]).includes(1)))).toBe(false)
  })
})

describe('günlük sınır', () => {
  it('24 saatte DAILY_CAP push sonrası gönderilmez, merkezde kalır; başka alıcı etkilenmez', async () => {
    const pending = Array.from({ length: 3 }, (_, i) => ({
      id: i + 1, event: 'homework_reviewed', recipient_profile_id: 'cok', title: 't', body: 'b', route: null, attempts: 0, expires_at: null,
    }))
    const { db, calls } = fakeDb({
      notification_outbox: [...pending, { id: 9, event: 'homework_reviewed', recipient_profile_id: 'az', title: 't', body: 'b', route: null, attempts: 0, expires_at: null }],
      // 'cok' bugün DAILY_CAP - 1 push almış: bu turda yalnız 1 tane daha.
      'notification_outbox:recent': Array.from({ length: DAILY_CAP - 1 }, () => ({ recipient_profile_id: 'cok' })),
      push_tokens: [
        { profile_id: 'cok', expo_token: 'ExponentPushToken[c]' },
        { profile_id: 'az', expo_token: 'ExponentPushToken[a]' },
      ],
    })
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: [{ status: 'ok' }, { status: 'ok' }] }) })
    const s = await dispatchPush(db, { now: NOON, fetchImpl: fetchImpl as unknown as typeof fetch })
    expect(s).toMatchObject({ rows: 4, sent: 2, capped: 2 })
    const sent = JSON.parse(fetchImpl.mock.calls[0][1].body as string)
    expect(sent.map((m: { to: string }) => m.to).sort()).toEqual(['ExponentPushToken[a]', 'ExponentPushToken[c]'])
    const capped = calls.find(c => c.op === 'update' && (c.payload as { last_error?: string })?.last_error === 'günlük sınır')
    expect(capped?.filters).toContainEqual(['in:id', [2, 3]])
  })
})

describe('son geçerlilik (194)', () => {
  it('süresi geçen satır gönderilmez, kapanır; süresi gelmeyen gider', async () => {
    const { db, calls } = fakeDb({
      notification_outbox: [
        { id: 1, event: 'session_reminder', recipient_profile_id: 'ogrenci', title: 'Dersin yaklaşıyor', body: 'b', route: '/haftam', attempts: 0, expires_at: '2026-12-01T08:00:00Z' },
        { id: 2, event: 'session_reminder', recipient_profile_id: 'ogrenci', title: 'Dersin yaklaşıyor', body: 'b', route: '/haftam', attempts: 0, expires_at: '2026-12-01T13:00:00Z' },
      ],
      push_tokens: [{ profile_id: 'ogrenci', expo_token: 'ExponentPushToken[iyi]' }],
    })
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: [{ status: 'ok' }] }) })
    const s = await dispatchPush(db, { now: NOON, fetchImpl: fetchImpl as unknown as typeof fetch })
    expect(s).toMatchObject({ rows: 2, sent: 1, expired: 1 })
    const sent = JSON.parse(fetchImpl.mock.calls[0][1].body as string)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ channelId: 'dersler' })
    const closed = calls.find(c => c.op === 'update' && (c.payload as { last_error?: string })?.last_error === 'süresi geçti')
    expect(closed?.filters).toContainEqual(['in:id', [1]])
  })
})

describe('mobil tercih listesi = sunucunun kabul ettiği olaylar', () => {
  it('en son notification_preferences_event_check ile apps/mobile/src/lib/push.ts PUSH_EVENTS aynı', () => {
    const dir = join(REPO_ROOT, 'supabase/migrations')
    const checks = readdirSync(dir)
      .filter(f => f.endsWith('.sql'))
      .sort()
      .flatMap(f => [...readFileSync(join(dir, f), 'utf8').matchAll(/notification_preferences_event_check\s+CHECK \(event IN \(([^)]*)\)\)/g)].map(m => m[1]))
    const lists = checks.map(c => [...c.matchAll(/'([a-z_]+)'/g)].map(m => m[1]))
    const server = [...lists.at(-1)!].sort()
    const mobileSrc = readRepo('apps/mobile/src/lib/push.ts')
    const block = mobileSrc.slice(mobileSrc.indexOf('PUSH_EVENTS = ['), mobileSrc.indexOf('] as const'))
    const mobile = [...new Set([...block.matchAll(/event: '([a-z_]+)'/g)].map(m => m[1]))].sort()
    expect(mobile).toEqual(server)
    // Göndericinin kanal eşlemesi de her push olayını kapsar.
    for (const e of mobile) expect(Object.keys(EVENT_CHANNEL)).toContain(e)
  })

  it('izinli olay listesi migration\'dan migration\'a yalnız BÜYÜR (194 parent_weekly\'yi düşürmüştü)', () => {
    const dir = join(REPO_ROOT, 'supabase/migrations')
    const lists = readdirSync(dir)
      .filter(f => f.endsWith('.sql'))
      .sort()
      .flatMap(f =>
        [...readFileSync(join(dir, f), 'utf8').matchAll(/notification_preferences_event_check\s+CHECK \(event IN \(([^)]*)\)\)/g)].map(m => ({
          f,
          events: [...m[1].matchAll(/'([a-z_]+)'/g)].map(x => x[1]),
        }))
      )
    expect(lists.length).toBeGreaterThanOrEqual(3)
    for (let i = 1; i < lists.length; i++) {
      const dropped = lists[i - 1].events.filter(e => !lists[i].events.includes(e))
      expect(dropped, `${lists[i].f}, ${lists[i - 1].f} listesinden olay düşürüyor`).toEqual([])
    }
  })
})

describe('bildirim merkezi ve hatırlatmalar (194)', () => {
  const sql = readRepo('supabase/migrations/194_notification_center_and_reminders.sql')
  it('istemci yalnız kendi satırını, yalnız gösterilecek sütunları okur; yalnız read_at yazar', () => {
    expect(sql).toMatch(/GRANT SELECT \(id, event, title, body, route, created_at, sent_at, read_at\) ON public\.notification_outbox TO authenticated/)
    expect(sql).toMatch(/GRANT UPDATE \(read_at\) ON public\.notification_outbox TO authenticated/)
    expect(sql).not.toMatch(/GRANT[^;(]*\b(INSERT|DELETE)\b[^;]*notification_outbox[^;]*authenticated/)
    expect(sql).not.toMatch(/GRANT SELECT ON public\.notification_outbox TO authenticated/)
    expect(sql.match(/recipient_profile_id = \(SELECT public\.current_profile_id\(\)\)/g)?.length).toBe(3)
  })
  it('kilit ekranında soyadı yok', () => {
    expect(sql).toMatch(/split_part\(trim\(st\.full_name\), ' ', 1\)/)
    expect(sql).not.toMatch(/\|\| *(r|st|s)\.full_name/)
  })
  it('hatırlatmanın son geçerliliği dersin başlangıcı; grup dersinde öğretmene tek bildirim', () => {
    expect(sql).toMatch(/'sess_rem:' \|\| r\.id \|\| ':s', r\.current_planned_at/)
    expect(sql).toMatch(/'sess_rem:' \|\| COALESCE\(r\.group_session_id, r\.id\) \|\| ':t:'/)
  })
  it('kuyruk fonksiyonları istemciye kapalı', () => {
    for (const fn of ['_notify_until', '_enqueue_session_reminders', '_enqueue_review_due']) {
      expect(sql).toMatch(new RegExp(`REVOKE ALL ON FUNCTION public\\.${fn}\\([^)]*\\) FROM PUBLIC, anon, authenticated`))
      expect(sql).not.toMatch(new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${fn}`))
    }
  })
})

describe('bildirim eylemleri (P6e)', () => {
  it('kategoriler uygulamadakiyle aynı; teslim bildirimi "onay" kategorisiyle gider', async () => {
    const mobileSrc = readRepo('apps/mobile/src/lib/push.ts')
    const block = mobileSrc.slice(mobileSrc.indexOf('NOTIFICATION_ACTIONS'), mobileSrc.indexOf('export function routeFromAction'))
    const mobile = [...block.matchAll(/^\s+(\w+): \{ action:/gm)].map(m => m[1]).sort()
    expect([...new Set(Object.values(EVENT_CATEGORY))].sort()).toEqual(mobile)

    const { db } = fakeDb({
      notification_outbox: [{ id: 1, event: 'homework_submitted', recipient_profile_id: 'ogretmen', title: 't', body: 'b', route: '/onaylar', attempts: 0, expires_at: null }],
      push_tokens: [{ profile_id: 'ogretmen', expo_token: 'ExponentPushToken[o]' }],
    })
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: [{ status: 'ok' }] }) })
    await dispatchPush(db, { now: NOON, fetchImpl: fetchImpl as unknown as typeof fetch })
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body as string)[0]).toMatchObject({ categoryId: 'onay', data: { route: '/onaylar' } })
  })
})

describe('ödeme alındı (195)', () => {
  const sql = readRepo('supabase/migrations/195_payment_received_notify.sql')
  it('yalnız aktif veliye, kilit ekranında tutar ve soyadı yok, eski ödemeler bildirilmez', () => {
    expect(sql).toMatch(/FROM public\.parent_student_links\s+WHERE student_id = NEW\.student_id AND status = 'active'/)
    expect(sql).toMatch(/split_part\(trim\(full_name\), ' ', 1\)/)
    expect(sql).not.toMatch(/amount_kurus[^;]*\|\||\|\|[^;]*amount_kurus/)
    expect(sql).toMatch(/NEW\.paid_on < \(NOW\(\) AT TIME ZONE 'Europe\/Istanbul'\)::DATE - 7/)
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\._notify_payment_received\(\) FROM PUBLIC, anon, authenticated/)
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
