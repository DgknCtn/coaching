import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { firstIssue, uuidSchema } from '../validation'
import { dbErrorToTr } from '../errors'
import { logAudit } from '../audit'
import { weekMonths, weekRange } from '../iso-week'

// GÖRÜŞMELER — sonuç işleme ve haftalık liste; web ve mobil ortak
// (docs/mobile-plan.md §3.2). "Yapıldı" derken saat sorulmaz: planlanan an
// gerçekleşme anı sayılır (RPC'de COALESCE).

const unitSchema = z.coerce.number().gt(0, 'Ders birimi sıfırdan büyük olmalı.').max(20, 'Ders birimi en fazla 20 olabilir.')
export const outcomeDetailsSchema = z.object({
  actualAtIso: z.string().optional().nullable(),
  durationMinutes: z.coerce.number().int().min(5).max(600).optional().nullable(),
  unitCount: unitSchema.optional().nullable(),
  cancelReason: z.string().trim().max(300).optional().nullable(),
})
export type OutcomeDetails = z.input<typeof outcomeDetailsSchema>
export type SessionStatus = 'yapildi' | 'yapilmadi' | 'iptal' | 'planlandi'

export async function setSessionOutcome(
  db: SupabaseClient,
  workspaceId: string,
  input: { studentId: string; sessionId: string; status: SessionStatus; note?: string; details?: OutcomeDetails }
): Promise<{ success: true; error?: undefined } | { error: string; success?: undefined }> {
  const parsed = z
    .object({
      studentId: uuidSchema,
      sessionId: uuidSchema,
      status: z.enum(['yapildi', 'yapilmadi', 'iptal', 'planlandi']),
      note: z.string().trim().max(500).optional().or(z.literal('')),
      details: outcomeDetailsSchema.optional(),
    })
    .safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const d = parsed.data.details
  let actualAt: string | null = null
  if (d?.actualAtIso) {
    const when = new Date(d.actualAtIso)
    if (Number.isNaN(when.getTime())) return { error: 'Geçerli bir tarih ve saat girin.' }
    actualAt = when.toISOString()
  }
  const { error } = await db.rpc('set_session_outcome_v2', {
    p_session_id: parsed.data.sessionId,
    p_status: parsed.data.status,
    p_actual_at: actualAt,
    p_duration_minutes: d?.durationMinutes ?? null,
    p_unit_count: d?.unitCount ?? null,
    p_note: parsed.data.note || null,
    p_cancel_reason: d?.cancelReason || null,
  })
  if (error) return { error: dbErrorToTr(error.message) }
  await logAudit(db, {
    workspaceId,
    action: 'session.outcome',
    entityType: 'student',
    entityId: parsed.data.studentId,
    detail: { sessionId: parsed.data.sessionId, status: parsed.data.status },
  })
  return { success: true }
}

export type WeekSession = {
  id: string
  studentId: string
  studentName: string
  at: string
  plannedAt: string
  status: SessionStatus
  durationMinutes: number | null
  note: string | null
  kind: string | null
}

/**
 * Haftanın görüşmeleri. Web ile aynı: önce haftanın aylarının oturumları
 * üretilir (generate_workspace_sessions, idempotent), sonra okunur.
 */
export async function loadWeekSessions(db: SupabaseClient, workspaceId: string, week: string): Promise<WeekSession[]> {
  for (const m of weekMonths(week)) {
    const [year, month] = m.split('-').map(Number)
    await db.rpc('generate_workspace_sessions', { p_workspace_id: workspaceId, p_year: year, p_month: month })
  }
  const { from, to } = weekRange(week)
  const [sessionsRes, studentsRes, servicesRes] = await Promise.all([
    db
      .from('student_service_session_view')
      .select('id, student_id, service_id, planned_at, current_planned_at, actual_at, duration_minutes, status, note')
      .eq('workspace_id', workspaceId)
      .gte('current_planned_at', from.toISOString())
      .lt('current_planned_at', to.toISOString())
      .order('current_planned_at')
      .limit(1000),
    db.from('students').select('id, full_name').eq('workspace_id', workspaceId),
    db.from('student_services').select('id, kind').eq('workspace_id', workspaceId),
  ])
  if (sessionsRes.error) throw sessionsRes.error
  const names = new Map((studentsRes.data ?? []).map(s => [s.id as string, s.full_name as string]))
  const kinds = new Map((servicesRes.data ?? []).map(s => [s.id as string, s.kind as string]))
  return (sessionsRes.data ?? []).map(s => ({
    id: s.id as string,
    studentId: s.student_id as string,
    studentName: names.get(s.student_id as string) ?? '—',
    at: ((s.actual_at ?? s.current_planned_at ?? s.planned_at) as string) ?? '',
    plannedAt: (s.planned_at as string) ?? '',
    status: s.status as SessionStatus,
    durationMinutes: (s.duration_minutes as number | null) ?? null,
    note: (s.note as string | null) ?? null,
    kind: kinds.get(s.service_id as string) ?? null,
  }))
}
