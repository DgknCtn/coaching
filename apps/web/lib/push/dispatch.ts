import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'

// BİLDİRİM GÖNDERİCİ (docs/mobile-plan.md §6.3) — kuyruktan (170) okur,
// tercihlere (169) ve sessiz saatlere uyar, Expo Push API'ye 100'lük
// gruplarla gönderir. Geçersiz cihaz anahtarını (DeviceNotRegistered)
// siler. Servis istemcisiyle çalışır; çağıran yalnız
// /api/push/dispatch (PUSH_DISPATCH_SECRET).

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send'
const BATCH = 300
const CHUNK = 100
const MAX_ATTEMPTS = 5
/**
 * Kişi başı 24 saatte en çok bu kadar PUSH (§10 hız sınırı). Aşan bildirim
 * gönderilmez ama merkezde durur (194) — bilgi kaybolmaz, telefon susar.
 */
export const DAILY_CAP = 12

/** Android bildirim kanalı — uygulamadaki kanallarla aynı adlar (lib/push.ts). */
export const EVENT_CHANNEL: Record<string, string> = {
  homework_published: 'odevler',
  homework_reviewed: 'odevler',
  homework_submitted: 'onaylar',
  support_reply: 'hesap',
  payment_notice: 'hesap',
  payment_received: 'hesap',
  lead_received: 'hesap',
  parent_weekly: 'odevler',
  session_reminder: 'dersler',
  review_due: 'odevler',
}

const istanbulHour = (d: Date) =>
  Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', hourCycle: 'h23' }).format(d))

export type QuietWindow = { start: number; end: number }
export const DEFAULT_QUIET: QuietWindow = { start: 22, end: 8 }
/** 197'nin sınırlarıyla en dar pencere: herkes için sessiz olan saatler. */
const ALWAYS_QUIET: QuietWindow = { start: 23, end: 6 }

/**
 * Bildirim eylem kategorisi (P6e) — uygulamadaki NOTIFICATION_ACTIONS ile
 * aynı adlar (apps/mobile/src/lib/push.ts). Düğme uygulamayı doğru ekranda
 * açar; arka planda işlem yapılmaz.
 */
export const EVENT_CATEGORY: Record<string, string> = {
  homework_submitted: 'onay',
  review_due: 'tekrar',
  homework_published: 'odev',
}

/** Sessiz saatler (§6.4, 197): Europe/Istanbul; varsayılan 22:00–08:00. */
export function isQuietHour(now: Date, w: QuietWindow = DEFAULT_QUIET): boolean {
  const hour = istanbulHour(now)
  return hour >= w.start || hour < w.end
}

/** Sessiz saatin bittiği an (İstanbul `end`:00), `now`dan sonraki ilk. */
export function quietEndsAt(now: Date, w: QuietWindow): Date {
  // Türkiye 2016'dan beri sabit UTC+3; saat başı hesabı bu yüzden basit.
  const shifted = new Date(now.getTime() + 3 * 3_600_000)
  const end = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate(), w.end) - 3 * 3_600_000
  return new Date(end > now.getTime() ? end : end + 86_400_000)
}

type OutboxRow = { id: number; event: string; recipient_profile_id: string; title: string; body: string; route: string | null; attempts: number; expires_at: string | null }
type Ticket = { status: 'ok' | 'error'; message?: string; details?: { error?: string } }

export type DispatchSummary = { skipped?: 'quiet'; rows: number; sent: number; noDevice: number; disabled: number; failed: number; expired: number; capped: number; deferred: number }

export async function dispatchPush(db: SupabaseClient, opts: { now?: Date; fetchImpl?: typeof fetch; accessToken?: string } = {}): Promise<DispatchSummary> {
  const now = opts.now ?? new Date()
  const doFetch = opts.fetchImpl ?? fetch
  const summary: DispatchSummary = { rows: 0, sent: 0, noDevice: 0, disabled: 0, failed: 0, expired: 0, capped: 0, deferred: 0 }

  // Gönderilmiş satırlar 30 gün sonra silinir (kişisel veri asgari).
  await db.from('notification_outbox').delete().lt('sent_at', new Date(now.getTime() - 30 * 86_400_000).toISOString())

  // Herkes için sessiz saatte (23–06) kuyruğa hiç bakılmaz.
  if (isQuietHour(now, ALWAYS_QUIET)) return { ...summary, skipped: 'quiet' }

  const { data: rowsData, error } = await db
    .from('notification_outbox')
    .select('id, event, recipient_profile_id, title, body, route, attempts, expires_at')
    .is('sent_at', null)
    .lte('send_after', now.toISOString())
    .lt('attempts', MAX_ATTEMPTS)
    .order('id')
    .limit(BATCH)
  if (error) throw new Error(`kuyruk okunamadı: ${error.message}`)
  const rows = (rowsData ?? []) as OutboxRow[]
  summary.rows = rows.length
  if (!rows.length) return summary

  const recipients = [...new Set(rows.map(r => r.recipient_profile_id))]
  const [tokensRes, prefsRes, recentRes, quietRes] = await Promise.all([
    db.from('push_tokens').select('profile_id, expo_token').in('profile_id', recipients),
    db.from('notification_preferences').select('profile_id, event').in('profile_id', recipients).eq('enabled', false),
    // Son 24 saatte GERÇEKTEN gönderilenler (last_error boş).
    db
      .from('notification_outbox')
      .select('recipient_profile_id')
      .in('recipient_profile_id', recipients)
      .gte('sent_at', new Date(now.getTime() - 86_400_000).toISOString())
      .is('last_error', null),
    db.from('notification_settings').select('profile_id, quiet_start, quiet_end').in('profile_id', recipients),
  ])
  if (tokensRes.error) throw new Error(`cihazlar okunamadı: ${tokensRes.error.message}`)
  const tokens = new Map<string, string[]>()
  for (const t of (tokensRes.data ?? []) as { profile_id: string; expo_token: string }[]) {
    tokens.set(t.profile_id, [...(tokens.get(t.profile_id) ?? []), t.expo_token])
  }
  // Sayım okunamazsa sınır uygulanmaz: bildirim kaçırmak, fazla bildirimden kötü.
  const sentToday = new Map<string, number>()
  for (const r of (recentRes.error ? [] : (recentRes.data ?? [])) as { recipient_profile_id: string }[]) {
    sentToday.set(r.recipient_profile_id, (sentToday.get(r.recipient_profile_id) ?? 0) + 1)
  }
  // Ayar okunamazsa varsayılan pencere: daha geniş olan, güvenli taraf.
  const quiet = new Map<string, QuietWindow>()
  for (const q of (quietRes.error ? [] : (quietRes.data ?? [])) as { profile_id: string; quiet_start: number; quiet_end: number }[]) {
    quiet.set(q.profile_id, { start: q.quiet_start, end: q.quiet_end })
  }
  const disabled = new Set(((prefsRes.data ?? []) as { profile_id: string; event: string }[]).map(p => `${p.profile_id}:${p.event}`))

  const done = (ids: number[], lastError: string | null) =>
    ids.length ? db.from('notification_outbox').update({ sent_at: now.toISOString(), last_error: lastError }).in('id', ids) : null

  const skipDisabled: number[] = []
  const skipNoDevice: number[] = []
  const skipExpired: number[] = []
  const skipCapped: number[] = []
  const deferTo = new Map<string, number[]>()
  const messages: { rowId: number; token: string; msg: object }[] = []
  for (const r of rows) {
    // Son geçerlilik (194): sessiz saatte bekleyen ders hatırlatması
    // ders geçtikten sonra GÖNDERİLMEZ; merkezde geçmiş olarak kalır.
    if (r.expires_at && new Date(r.expires_at).getTime() <= now.getTime()) {
      skipExpired.push(r.id)
      continue
    }
    // Alıcının sessiz saati: atılmaz, pencerenin bitişine ertelenir (send_after);
    // böylece bekleyenler her dakikanın kuyruk okumasını doldurmaz.
    const w = quiet.get(r.recipient_profile_id) ?? DEFAULT_QUIET
    if (isQuietHour(now, w)) {
      const at = quietEndsAt(now, w).toISOString()
      deferTo.set(at, [...(deferTo.get(at) ?? []), r.id])
      continue
    }
    if (disabled.has(`${r.recipient_profile_id}:${r.event}`)) {
      skipDisabled.push(r.id)
      continue
    }
    const list = tokens.get(r.recipient_profile_id) ?? []
    if (!list.length) {
      skipNoDevice.push(r.id)
      continue
    }
    const count = sentToday.get(r.recipient_profile_id) ?? 0
    if (count >= DAILY_CAP) {
      skipCapped.push(r.id)
      continue
    }
    sentToday.set(r.recipient_profile_id, count + 1)
    for (const token of list) {
      messages.push({
        rowId: r.id,
        token,
        msg: {
          to: token,
          title: r.title,
          body: r.body,
          sound: 'default',
          channelId: EVENT_CHANNEL[r.event] ?? 'hesap',
          ...(EVENT_CATEGORY[r.event] ? { categoryId: EVENT_CATEGORY[r.event] } : {}),
          data: r.route ? { route: r.route } : {},
        },
      })
    }
  }
  await done(skipDisabled, 'tercih kapalı')
  await done(skipNoDevice, 'cihaz yok')
  await done(skipExpired, 'süresi geçti')
  await done(skipCapped, 'günlük sınır')
  for (const [at, ids] of deferTo) await db.from('notification_outbox').update({ send_after: at }).in('id', ids)
  summary.disabled = skipDisabled.length
  summary.noDevice = skipNoDevice.length
  summary.expired = skipExpired.length
  summary.capped = skipCapped.length
  summary.deferred = [...deferTo.values()].reduce((n, ids) => n + ids.length, 0)

  const okRows = new Set<number>()
  const failedRows = new Map<number, string>()
  const deadTokens: string[] = []
  for (let i = 0; i < messages.length; i += CHUNK) {
    const chunk = messages.slice(i, i + CHUNK)
    try {
      const res = await doFetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(opts.accessToken ? { Authorization: `Bearer ${opts.accessToken}` } : {}),
        },
        body: JSON.stringify(chunk.map(m => m.msg)),
      })
      if (!res.ok) throw new Error(`Expo ${res.status}`)
      const tickets = ((await res.json()) as { data?: Ticket[] }).data ?? []
      chunk.forEach((m, j) => {
        const t = tickets[j]
        if (t?.status === 'ok') okRows.add(m.rowId)
        else if (t?.details?.error === 'DeviceNotRegistered') deadTokens.push(m.token)
        else failedRows.set(m.rowId, t?.message ?? 'bilinmeyen hata')
      })
    } catch (e) {
      for (const m of chunk) failedRows.set(m.rowId, e instanceof Error ? e.message : String(e))
    }
  }

  if (deadTokens.length) await db.from('push_tokens').delete().in('expo_token', deadTokens)

  // En az bir cihaza ulaşan satır gönderilmiş sayılır; hiçbirine ulaşamayan
  // tekrar denenir (en çok 5 kez). Yalnız ölü anahtarlara giden satır kapanır.
  const allRowIds = [...new Set(messages.map(m => m.rowId))]
  const sentIds = allRowIds.filter(id => okRows.has(id))
  const deadOnly = allRowIds.filter(id => !okRows.has(id) && !failedRows.has(id))
  const retry = allRowIds.filter(id => !okRows.has(id) && failedRows.has(id))
  await done(sentIds, null)
  await done(deadOnly, 'cihaz kaydı geçersiz')
  for (const id of retry) {
    const row = rows.find(r => r.id === id)!
    await db.from('notification_outbox').update({ attempts: row.attempts + 1, last_error: failedRows.get(id)!.slice(0, 300) }).eq('id', id)
  }
  summary.sent = sentIds.length
  summary.failed = retry.length
  return summary
}
