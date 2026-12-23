import type { SupabaseClient } from '@supabase/supabase-js'
import { localDateString, todayDateString } from '../homework-status'
import { statusFromOperationRow, type OperationStatusRow } from '../operation-status'
import { STATUS_LABEL, STATUS_ORDER, type StudentStatus } from '../student-status'
import { firstIssue, uuidSchema } from '../validation'
import { dbErrorToTr } from '../errors'
import { loadStudentWorkloads, workloadOf } from './student-workload'

// ÖĞRETMEN · BUGÜN — web /teacher ile aynı kaynaklar: öğrencilerin işletim
// görünümü (durum hesabı ortak), ±2 günlük planlı görüşmeler ve son 14
// günün öğrenci gün notları.

type Nested<T> = T | T[] | null
const one = <T,>(v: Nested<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

export type TodaySession = { id: string; at: string; kind: string | null; studentId: string; studentName: string }
export type RosterRow = {
  studentId: string
  name: string
  status: StudentStatus
  /** Durumun en önemli nedeni; yolunda ise "Yolunda". */
  reason: string
  /** Haftanın teslim edilen yüzdesi; haftası ya da ödevi yoksa null. */
  percent: number | null
}
export type DayNote = { id: string; studentId: string; studentName: string; date: string; text: string; seen: boolean }

export async function loadTeacherToday(db: SupabaseClient, workspaceId: string, now: Date = new Date()) {
  const [studentsRes, upcomingRes, dayNotesRes, workloads] = await Promise.all([
    db.from('teacher_student_operation_view').select('*').eq('workspace_id', workspaceId),
    db
      .from('service_sessions')
      .select('id, planned_at, current_planned_at, status, student_id, student_services(kind), students!inner(status, full_name)')
      .eq('workspace_id', workspaceId)
      .eq('students.status', 'active')
      .eq('status', 'planlandi')
      .gte('current_planned_at', new Date(now.getTime() - 2 * 86_400_000).toISOString())
      .lte('current_planned_at', new Date(now.getTime() + 2 * 86_400_000).toISOString()),
    db
      .from('student_day_notes')
      .select('id, student_id, note_date, note_text, updated_at, seen_at')
      .eq('workspace_id', workspaceId)
      .gte('note_date', localDateString(new Date(now.getTime() - 14 * 86_400_000)))
      .order('updated_at', { ascending: false })
      .limit(30),
    loadStudentWorkloads(db, workspaceId, now),
  ])
  if (studentsRes.error) throw studentsRes.error
  const today = todayDateString(now)

  type Row = OperationStatusRow & { student_id: string; student_full_name: string | null; approval_pending_count: number | null }
  const rows = (studentsRes.data ?? []) as Row[]
  const nameById = new Map(rows.map(r => [r.student_id, r.student_full_name ?? '—']))

  const sessions: TodaySession[] | null = upcomingRes.error
    ? null
    : (upcomingRes.data ?? [])
        .map(s => ({
          id: s.id as string,
          at: ((s.current_planned_at ?? s.planned_at) as string) ?? '',
          kind: (one(s.student_services as Nested<{ kind: string }>)?.kind ?? null) as string | null,
          studentId: s.student_id as string,
          studentName: one(s.students as Nested<{ full_name: string }>)?.full_name ?? '—',
        }))
        .filter(s => s.at && localDateString(new Date(s.at)) === today)
        .sort((a, b) => a.at.localeCompare(b.at))

  // Onay bekleyenler burada tekrarlanmaz: kendi kartları var.
  const roster: RosterRow[] = rows
    .map(r => {
      const c = statusFromOperationRow(r, workloadOf(workloads, r.student_id), now)
      return {
        studentId: r.student_id,
        name: r.student_full_name ?? '—',
        status: c.status,
        reason: c.signals[0] ?? STATUS_LABEL[c.status],
        percent: r.weekly_flow_id && Number(r.weekly_total ?? 0) > 0 ? Number(r.weekly_submitted_percent ?? 0) : null,
      }
    })
    .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.name.localeCompare(b.name, 'tr'))

  const notes: DayNote[] = dayNotesRes.error
    ? []
    : (dayNotesRes.data ?? []).map(n => ({
        id: n.id as string,
        studentId: n.student_id as string,
        studentName: nameById.get(n.student_id as string) ?? '—',
        date: n.note_date as string,
        text: n.note_text as string,
        seen: !!n.seen_at,
      }))

  return {
    sessions,
    approvalCount: rows.reduce((n, r) => n + Number(r.approval_pending_count ?? 0), 0),
    approvals: rows.filter(r => Number(r.approval_pending_count ?? 0) > 0).map(r => ({ studentId: r.student_id, name: r.student_full_name ?? '—' })),
    /** Bütün aktif öğrenciler, ilgi bekleyen önce. */
    roster,
    /** Müdahale, geride ya da plansız. */
    attention: roster.filter(r => r.status === 'mudahale' || r.status === 'geride' || r.status === 'plan_yok'),
    notes,
    studentCount: rows.length,
  }
}

/** Gün notunu "görüldü" işaretler (§17A); not öğrencinin satırı, RPC ile. */
export async function markDayNoteSeen(db: SupabaseClient, noteId: string): Promise<{ error?: string }> {
  const parsed = uuidSchema.safeParse(noteId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db.rpc('mark_day_note_seen', { p_note_id: parsed.data })
  if (error) return { error: dbErrorToTr(error.message) }
  return {}
}
