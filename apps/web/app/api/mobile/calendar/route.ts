import { z } from 'zod'
import * as core from '@/lib/calendar/core'
import { calendarConfigured } from '@/lib/google/calendar'
import { errorJson, json, parseBody, rejectBrowser, teacherFromBearer } from '@/lib/mobile-api'

// GOOGLE TAKVİM — mobil (docs/mobile-plan.md §3.7). Bağlantı akışı ve
// güvenlik gerekçesi lib/calendar/core.ts'te. Google anahtarı ve şifreleme
// anahtarı sunucuda kalır; cihaza yalnız durum döner.

export const dynamic = 'force-dynamic'

const uuid = z.string().uuid()
const Body = z.discriminatedUnion('op', [
  z.object({ op: z.literal('status'), workspaceId: uuid }),
  z.object({ op: z.literal('ticket'), workspaceId: uuid }),
  z.object({ op: z.literal('complete'), workspaceId: uuid, result: z.string().min(20).max(3000) }),
  z.object({ op: z.literal('sync'), workspaceId: uuid }),
  z.object({ op: z.literal('disconnect'), workspaceId: uuid }),
])

export async function POST(request: Request) {
  const blocked = rejectBrowser(request)
  if (blocked) return blocked
  const body = await parseBody(request, Body)
  if ('response' in body) return body.response
  const b = body.data

  const t = await teacherFromBearer(request, b.workspaceId)
  if (!t) return errorJson('Bu işlem için öğretmen yetkisi gerekiyor.', 403)
  const ctx: core.CalendarCtx = { supabase: t.supabase, workspaceId: b.workspaceId, profileId: t.profileId }

  switch (b.op) {
    case 'status': {
      if (!calendarConfigured()) return json({ configured: false, connection: null })
      const c = await core.ownConnection(ctx)
      return json({
        configured: true,
        connection: c ? { email: c.google_email, status: c.status, lastSyncedAt: c.last_synced_at, lastError: c.last_error } : null,
      })
    }
    case 'ticket':
      if (!calendarConfigured()) return errorJson('Google Calendar henüz yapılandırılmadı.')
      return json({ ticket: core.issueCalendarTicket(t.user.id, b.workspaceId) })
    case 'complete': {
      const r = core.openCalendarResult(b.result, { userId: t.user.id, workspaceId: b.workspaceId })
      if (!r) return errorJson('Bağlantı sonucu geçersiz ya da süresi dolmuş; tekrar deneyin.')
      const saved = await core.saveCalendarConnection(t.supabase, b.workspaceId, r.email, r.refreshToken)
      return saved.error ? errorJson('Bağlantı kaydedilemedi; tekrar deneyin.') : json({ ok: true })
    }
    case 'sync': {
      const r = await core.syncCalendarNow(ctx)
      return r.error ? errorJson(r.error) : json({ ok: true })
    }
    case 'disconnect': {
      const r = await core.disconnectCalendar(ctx)
      return r.error ? errorJson(r.error) : json({ ok: true })
    }
  }
}
