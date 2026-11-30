import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { dbErrorToTr } from '@/lib/auth-errors'
import { logAudit } from '@/lib/audit'
import { decryptToken, encryptToken } from '@/lib/calendar/crypto'
import { calendarConfigured, revokeToken } from '@/lib/google/calendar'
import { syncConnection, type SyncSummary } from '@/lib/calendar/sync'

// GOOGLE CALENDAR ÇEKİRDEĞİ — web eylemleri, OAuth dönüşü ve mobil uç
// (/api/mobile/calendar) için tek uygulama. Hepsi öğretmenin KENDİ
// oturumuyla çalışır; servis istemcisi yok. Yetki RPC'lerde de
// doğrulanır (_calendar_caller_ok: bağlantının sahibi).

export type CalendarCtx = { supabase: SupabaseClient; workspaceId: string; profileId: string }

export async function ownConnection(ctx: CalendarCtx) {
  const { data } = await ctx.supabase
    .from('calendar_connections')
    .select('id, calendar_ids, status, google_email, last_synced_at, last_error')
    .eq('workspace_id', ctx.workspaceId)
    .eq('profile_id', ctx.profileId)
    .maybeSingle()
  return data as {
    id: string
    calendar_ids: string[]
    status: string
    google_email: string | null
    last_synced_at: string | null
    last_error: string | null
  } | null
}

/** Şifreli anahtarı kaydeder, denetim kaydı yazar, ilk eşitlemeyi süre sınırlı dener. */
export async function saveCalendarConnection(
  supabase: SupabaseClient,
  workspaceId: string,
  email: string | null,
  refreshToken: string
): Promise<{ error?: string }> {
  const { data: connectionId, error } = await supabase.rpc('save_calendar_connection', {
    p_workspace_id: workspaceId,
    p_google_email: email,
    p_refresh_token_enc: encryptToken(refreshToken),
  })
  if (error || !connectionId) return { error: 'kayit' }
  await logAudit(supabase, { workspaceId, action: 'calendar.connect', entityType: 'workspace', entityId: workspaceId, detail: { email } })
  // İlk eşitleme: süre sınırlı; Google yavaşsa öğretmen beklemez.
  await Promise.race([
    syncConnection(supabase, connectionId as string).catch(() => null),
    new Promise(resolve => setTimeout(resolve, 8000)),
  ])
  return {}
}

export async function syncCalendarNow(ctx: CalendarCtx): Promise<{ error?: string; summary?: SyncSummary }> {
  if (!calendarConfigured()) return { error: 'Google Calendar henüz yapılandırılmadı.' }
  const connection = await ownConnection(ctx)
  if (!connection) return { error: 'Bağlı bir Google Takvimi yok.' }
  const summary = await syncConnection(ctx.supabase, connection.id)
  if (summary.needsReauth) return { error: 'Google bağlantısının süresi doldu; Ayarlar\'dan yeniden bağlanın.', summary }
  if (summary.error) return { error: summary.error, summary }
  return { summary }
}

/** Bağlantıyı kopar: Google'da iptal + anahtar ve bağlar silinir; İz oturumları kalır. */
export async function disconnectCalendar(ctx: CalendarCtx): Promise<{ error?: string }> {
  const connection = await ownConnection(ctx)
  if (!connection) return {}
  try {
    const { data: secret } = await ctx.supabase.rpc('get_calendar_secret', { p_connection_id: connection.id })
    if (secret && calendarConfigured()) await revokeToken(decryptToken(secret as string))
  } catch {
    // Google'da iptal düşse de İz'deki anahtar aşağıda silinir.
  }
  const { error } = await ctx.supabase.rpc('delete_calendar_connection', { p_connection_id: connection.id })
  if (error) return { error: dbErrorToTr(error.message) }
  await logAudit(ctx.supabase, { workspaceId: ctx.workspaceId, action: 'calendar.disconnect', entityType: 'workspace', entityId: ctx.workspaceId })
  return {}
}

// ---------- Mobil bağlantı akışı (docs/mobile-plan.md §3.7) ----------
//
// Sistem tarayıcısında web oturum çerezi yok. Bu yüzden:
// 1. Uygulama bearer ile BİLET alır: kullanıcıya ve alana bağlı, 5 dakikalık,
//    sunucu anahtarıyla şifreli (AES-GCM: içerik okunamaz, değiştirilemez).
// 2. /connect?ticket= bileti doğrular, OAuth'u başlatır (aynı istemci, aynı
//    dönüş adresi, aynı kapsam).
// 3. Dönüşte anahtar KAYDEDİLMEZ; şifreli, kullanıcıya bağlı, 10 dakikalık
//    bir SONUÇ uygulamaya (iz://calendar) döner. Uygulama bunu bearer ile
//    /api/mobile/calendar'a verir; kullanıcı eşleşirse KENDİ oturumuyla
//    kaydedilir. Sonucu ele geçiren başka bir uygulama onu kendi hesabına
//    bağlayamaz (kullanıcı kimliği tutmaz); Google anahtarı cihazda açık
//    halde hiç bulunmaz.

const TICKET_MS = 5 * 60_000
const RESULT_MS = 10 * 60_000

export function issueCalendarTicket(userId: string, workspaceId: string, now = Date.now()): string {
  return encryptToken(JSON.stringify({ k: 'ticket', u: userId, w: workspaceId, x: now + TICKET_MS }))
}

export function readCalendarTicket(ticket: string, now = Date.now()): { userId: string; workspaceId: string } | null {
  try {
    const t = JSON.parse(decryptToken(ticket)) as { k?: string; u?: string; w?: string; x?: number }
    if (t.k !== 'ticket' || !t.u || !t.w || !t.x || t.x < now) return null
    return { userId: t.u, workspaceId: t.w }
  } catch {
    return null
  }
}

export function sealCalendarResult(r: { userId: string; workspaceId: string; email: string | null; refreshToken: string }, now = Date.now()): string {
  return encryptToken(JSON.stringify({ k: 'result', u: r.userId, w: r.workspaceId, e: r.email, r: r.refreshToken, x: now + RESULT_MS }))
}

export function openCalendarResult(
  blob: string,
  expect: { userId: string; workspaceId: string },
  now = Date.now()
): { email: string | null; refreshToken: string } | null {
  try {
    const t = JSON.parse(decryptToken(blob)) as { k?: string; u?: string; w?: string; e?: string | null; r?: string; x?: number }
    if (t.k !== 'result' || !t.r || !t.x || t.x < now) return null
    if (t.u !== expect.userId || t.w !== expect.workspaceId) return null
    return { email: t.e ?? null, refreshToken: t.r }
  } catch {
    return null
  }
}
