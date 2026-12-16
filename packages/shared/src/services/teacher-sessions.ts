import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { firstIssue, uuidSchema } from '../validation'
import { dbErrorToTr } from '../errors'
import { logAudit } from '../audit'
import { weekMonths, weekRange } from '../iso-week'
import { deriveMainContact, type ServiceLike } from '../service-structure'
import { shouldAskToMoveDue } from '../weekly-flow'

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
  isExtra: boolean
  /** 'takvim' = ritimden üretildi · 'elle' = takvim dışı · 'telafi'. Planlı ve takvim dışıysa silinebilir (140). */
  source: string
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
      .select('id, student_id, service_id, planned_at, current_planned_at, actual_at, duration_minutes, status, note, is_extra, source')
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
    isExtra: (s.is_extra as boolean | null) ?? false,
    source: (s.source as string | null) ?? 'takvim',
  }))
}

// ─── TAŞIMA / TEK SEFERLİK OTURUM (web gorusmeler/actions.ts ile ortak) ───
// İş kuralları (planlanan tarih korunur, telafi asıl aya yazılır) 075'teki
// RPC'lerde; burada doğrulama, denetim kaydı ve "akış teslimi taşınsın mı?"
// sorusu (R7/05 §4, kabul #11) bir kez yazılır.

export type FlowDueProposal =
  | { kind: 'ask'; flowId: string; currentDueAt: string; proposedDueAt: string }
  | { kind: 'locked'; currentDueAt: string }
  | null

const isoWhen = (iso: string) => {
  const when = new Date(iso)
  return Number.isNaN(when.getTime()) ? null : when
}

/**
 * Ertelenen oturum ana temas mı, öyleyse akışın son teslimi ne olurdu?
 * DÖNEN ŞEY BİR KARAR DEĞİL, BİR SORUDUR — otomatik taşımak öğretmenin
 * koymadığı bir kapanışı resmî hâle getirirdi. Hiç sorulmaz: oturum ana
 * temasın değilse, aktif akış yoksa; son teslim ÖZEL seçilmişse soru
 * yerine hatırlatma (`locked`) döner.
 */
export async function proposeFlowDueMove(
  db: SupabaseClient,
  input: { workspaceId: string; studentId: string; sessionId: string; newAt: Date }
): Promise<FlowDueProposal> {
  const { workspaceId, studentId, sessionId, newAt } = input
  const { data: session } = await db
    .from('service_sessions')
    .select('service_id')
    .eq('id', sessionId)
    .eq('workspace_id', workspaceId)
    .maybeSingle()
  if (!session?.service_id) return null

  const { data: serviceRows } = await db
    .from('student_services')
    .select('id, kind, participation, medium, weekday, start_time, start_date, status, submission_offset_minutes, is_main_contact')
    .eq('student_id', studentId)
    .eq('workspace_id', workspaceId)
  const services = (serviceRows ?? []).map(s => ({
    id: s.id,
    kind: s.kind,
    participation: s.participation,
    medium: s.medium,
    weekday: s.weekday,
    startTime: String(s.start_time).slice(0, 5),
    startDate: s.start_date,
    status: s.status,
    submissionOffsetMinutes: s.submission_offset_minutes ?? 0,
    isMainContact: s.is_main_contact ?? false,
  })) as ServiceLike[]

  // Ana temas kararı TEK yerde: deriveMainContact (Koçluk > Birebir > Grup).
  const anchor = deriveMainContact(services)
  if (!anchor || anchor.id !== session.service_id) return null

  const { data: flow } = await db
    .from('weekly_flows')
    .select('id, due_at, due_source, status')
    .eq('student_id', studentId)
    .eq('workspace_id', workspaceId)
    .eq('status', 'active')
    .maybeSingle()
  if (!flow) return null

  if (!shouldAskToMoveDue({ dueSource: flow.due_source as 'anchor' | 'custom', status: flow.status as 'active' | 'closed' })) {
    return { kind: 'locked', currentDueAt: flow.due_at as string }
  }
  // Yeni kapanış = oturumun yeni saati − teslim payı (074: submission_offset_minutes).
  const proposed = new Date(newAt.getTime() - (anchor.submissionOffsetMinutes ?? 0) * 60_000)
  return { kind: 'ask', flowId: flow.id as string, currentDueAt: flow.due_at as string, proposedDueAt: proposed.toISOString() }
}

const rescheduleSchema = z.object({
  studentId: uuidSchema,
  sessionId: uuidSchema,
  newAtIso: z.string().min(1, 'Yeni tarih ve saat gerekli.'),
  note: z.string().trim().max(500).optional().or(z.literal('')),
})

/** Tek seferlik tarih değişikliği; ana temassa akış teslimi SORULUR (`moveDue`). */
export async function rescheduleSession(
  db: SupabaseClient,
  ctx: { workspaceId: string },
  input: z.input<typeof rescheduleSchema>
): Promise<{ success: true; moveDue: FlowDueProposal; error?: undefined } | { error: string; success?: undefined }> {
  const parsed = rescheduleSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const when = isoWhen(parsed.data.newAtIso)
  if (!when) return { error: 'Geçerli bir tarih ve saat girin.' }
  const { studentId, sessionId } = parsed.data
  const { error } = await db.rpc('reschedule_session', {
    p_session_id: sessionId,
    p_new_at: when.toISOString(),
    p_note: parsed.data.note || null,
  })
  if (error) return { error: dbErrorToTr(error.message) }
  await logAudit(db, {
    workspaceId: ctx.workspaceId,
    action: 'session.reschedule',
    entityType: 'student',
    entityId: studentId,
    detail: { sessionId, newAt: when.toISOString() },
  })
  return { success: true, moveDue: await proposeFlowDueMove(db, { workspaceId: ctx.workspaceId, studentId, sessionId, newAt: when }) }
}

/** Akış son teslimini ana temasın yeni saatine taşır — yalnız öğretmen "evet" deyince. */
export async function moveActiveFlowDue(
  db: SupabaseClient,
  ctx: { workspaceId: string },
  input: { studentId: string; flowId: string; dueAtIso: string }
): Promise<{ success: true; error?: undefined } | { error: string; success?: undefined }> {
  const parsed = z
    .object({ studentId: uuidSchema, flowId: uuidSchema, dueAtIso: z.string().min(1, 'Yeni son teslim gerekli.') })
    .safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const when = isoWhen(parsed.data.dueAtIso)
  if (!when) return { error: 'Geçerli bir tarih ve saat girin.' }
  // Kaynak `anchor` kalır: tarih hâlâ ana temastan türüyor.
  const { error } = await db.rpc('set_weekly_flow_due', { p_flow_id: parsed.data.flowId, p_due_at: when.toISOString(), p_source: 'anchor' })
  if (error) return { error: dbErrorToTr(error.message) }
  await logAudit(db, {
    workspaceId: ctx.workspaceId,
    action: 'flow.due_change',
    entityType: 'student',
    entityId: parsed.data.studentId,
    detail: { flowId: parsed.data.flowId, dueAt: when.toISOString(), source: 'anchor' },
  })
  return { success: true }
}

const adhocSchema = z.object({
  studentId: uuidSchema,
  serviceId: uuidSchema,
  plannedAtIso: z.string().min(1, 'Tarih ve saat gerekli.'),
  isExtra: z.boolean().optional(),
  durationMinutes: z.coerce.number().int().min(5).max(600).optional().nullable(),
  note: z.string().trim().max(500).optional().or(z.literal('')),
})

/** Takvim dışı oturum: esnek ritimli hizmetin dersi ya da ek ders (M1.0-02 §4). */
export async function createAdhocSession(
  db: SupabaseClient,
  ctx: { workspaceId: string },
  input: z.input<typeof adhocSchema>
): Promise<{ success: true; sessionId: string; error?: undefined } | { error: string; success?: undefined }> {
  const parsed = adhocSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const v = parsed.data
  const when = isoWhen(v.plannedAtIso)
  if (!when) return { error: 'Geçerli bir tarih ve saat girin.' }
  const { data, error } = await db.rpc('create_adhoc_session', {
    p_service_id: v.serviceId,
    p_planned_at: when.toISOString(),
    p_is_extra: v.isExtra ?? false,
    p_duration_minutes: v.durationMinutes ?? null,
    p_note: v.note || null,
  })
  if (error) return { error: dbErrorToTr(error.message) }
  await logAudit(db, {
    workspaceId: ctx.workspaceId,
    action: 'session.create',
    entityType: 'student',
    entityId: v.studentId,
    detail: { serviceId: v.serviceId, plannedAt: when.toISOString(), isExtra: v.isExtra ?? false },
  })
  return { success: true, sessionId: data as string }
}

/** Elle eklenmiş, henüz sonuçlanmamış oturumu geri alır (yanlış tarih). */
export async function deleteAdhocSession(
  db: SupabaseClient,
  input: { studentId: string; sessionId: string }
): Promise<{ success: true; error?: undefined } | { error: string; success?: undefined }> {
  const parsed = z.object({ studentId: uuidSchema, sessionId: uuidSchema }).safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db.rpc('delete_adhoc_session', { p_session_id: parsed.data.sessionId })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}

export type BookableService = { id: string; studentId: string; studentName: string; kind: string; cadence: string | null; label: string }

/** Ders eklenebilecek AKTİF hizmetler (öğrenci adıyla, Türkçe sıralı). */
export async function loadBookableServices(db: SupabaseClient, workspaceId: string): Promise<BookableService[]> {
  const [svc, stu] = await Promise.all([
    db.from('student_services').select('id, student_id, kind, participation, medium, cadence, status').eq('workspace_id', workspaceId).eq('status', 'active'),
    db.from('students').select('id, full_name').eq('workspace_id', workspaceId).eq('status', 'active'),
  ])
  if (svc.error) throw svc.error
  const names = new Map((stu.data ?? []).map(s => [s.id as string, s.full_name as string]))
  return (svc.data ?? [])
    // Grup dersine elle oturum eklenmez (140: create_adhoc_session).
    .filter(s => names.has(s.student_id as string) && s.participation !== 'grup')
    .map(s => ({
      id: s.id as string,
      studentId: s.student_id as string,
      studentName: names.get(s.student_id as string)!,
      kind: s.kind as string,
      cadence: (s.cadence as string | null) ?? null,
      label: `${s.kind === 'ders' ? 'Ders' : 'Koçluk'} · ${s.medium === 'online' ? 'online' : 'yüz yüze'}`,
    }))
    .sort((a, b) => a.studentName.localeCompare(b.studentName, 'tr') || a.label.localeCompare(b.label, 'tr'))
}
