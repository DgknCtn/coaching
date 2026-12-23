import type { SupabaseClient } from '@supabase/supabase-js'
import { localDateString } from '../homework-status'
import { dueFromNextSession, pickDefaultDue } from '../homework-defaults'
import { defaultSubmissionDeadline, deriveMainContact, type ServiceLike } from '../service-structure'
import { loadBookMap } from '../book-map'
import { recentBooks } from '../homework-continue'

// ÖDEV VER — mobil için varsayılanlar. Teslim tarihi kuralı web ödev
// ekranıyla AYNI (pickDefaultDue): aktif haftanın kapanışı → sıradaki ders →
// ana iletişim günü. Web'in otomatik kaydedilen taslağı (weekly_plan_drafts)
// web kurucusunun durumudur; mobil onu okumaz.

export async function loadHomeworkNew(
  db: SupabaseClient,
  ctx: { workspaceId: string; studentId: string },
  now: Date = new Date()
) {
  const { workspaceId, studentId } = ctx
  const [termRes, flowRes, servicesRes, nextSessionsRes, books, recentRes] = await Promise.all([
    db.from('academic_terms').select('id, name').eq('workspace_id', workspaceId).eq('status', 'active').order('created_at', { ascending: false }).limit(1).maybeSingle(),
    db.from('weekly_flows').select('id, due_at').eq('student_id', studentId).eq('workspace_id', workspaceId).eq('status', 'active').maybeSingle(),
    db
      .from('student_services')
      .select('id, kind, participation, medium, cadence, weekday, start_time, weekday_2, start_time_2, start_date, status, submission_offset_minutes, is_main_contact')
      .eq('student_id', studentId)
      .eq('workspace_id', workspaceId),
    db
      .from('service_sessions')
      .select('service_id, current_planned_at')
      .eq('student_id', studentId)
      .eq('workspace_id', workspaceId)
      .eq('status', 'planlandi')
      .gt('current_planned_at', now.toISOString())
      .order('current_planned_at')
      .limit(20),
    loadBookMap(db, { workspaceId, studentId }),
    db
      .from('homework_batches')
      .select('id, homework_items(book_id)')
      .eq('student_id', studentId)
      .eq('workspace_id', workspaceId)
      .order('created_at', { ascending: false })
      .limit(20),
  ])
  for (const r of [termRes, flowRes, servicesRes]) if (r.error) throw r.error

  const services = (servicesRes.data ?? []).map(s => ({
    id: s.id,
    kind: s.kind,
    participation: s.participation,
    medium: s.medium,
    cadence: s.cadence ?? undefined,
    weekday: s.weekday,
    startTime: String(s.start_time).slice(0, 5),
    weekday2: s.weekday_2 ?? null,
    startTime2: s.start_time_2 ? String(s.start_time_2).slice(0, 5) : null,
    startDate: s.start_date,
    status: s.status,
    submissionOffsetMinutes: s.submission_offset_minutes ?? 0,
    isMainContact: Boolean(s.is_main_contact),
  })) as ServiceLike[]
  const anchor = deriveMainContact(services)
  const anchorAt = anchor ? defaultSubmissionDeadline(anchor, now) : null
  const activeServiceIds = new Set(services.filter(s => s.status === 'active').map(s => s.id))
  const nextSession = dueFromNextSession(
    ((nextSessionsRes.data ?? []) as { service_id: string; current_planned_at: string }[])
      .filter(r => activeServiceIds.has(r.service_id))
      .map(r => ({ serviceId: r.service_id, at: r.current_planned_at })),
    new Map(services.map(s => [s.id, s.submissionOffsetMinutes ?? 0])),
    anchor?.id ?? null,
    now
  )
  const picked = pickDefaultDue({
    draftDue: null,
    activeFlowDueAt: (flowRes.data?.due_at as string | undefined) ?? null,
    nextSession,
    anchor: anchor && anchorAt ? { dueAt: anchorAt.toISOString(), serviceId: anchor.id } : null,
    now,
    today: localDateString(now),
  })
  // Yalnız sıralama ve öneri için; okunamazsa ödev yine verilebilir.
  const recent = recentBooks(
    ((recentRes.data ?? []) as { id: string; homework_items: { book_id: string | null }[] | null }[]).flatMap(b =>
      (b.homework_items ?? []).map(i => ({ book_id: i.book_id, homework_batch_id: b.id }))
    )
  )
  return {
    term: (termRes.data as { id: string; name: string } | null) ?? null,
    books,
    recent,
    defaultDueAt: picked.dueAt,
    defaultDueSource: picked.source,
  }
}
