import type { SupabaseClient } from '@supabase/supabase-js'
import { singleResult } from '../data-result'
import { fetchAllRows } from '../fetch-all'
import { isOverdue, localDateString, overdueDays } from '../homework-status'
import { STATUS_THRESHOLDS } from '../student-status'

// VERİLEN İŞ: durum hesabının paydası (docs/web-ux-plan.md §7.5).
//
// `teacher_student_operation_view` yalnız geciken çalışma SAYISINI veriyor;
// 17 geciken çalışmanın ağır mı hafif mi olduğu, kaç işin teslim gününün
// geldiğine bağlı. Ödev grubu başına sayımlar okunur, kalemlerin kendisi
// değil: 16 öğrencide 45 satır.

const DAY_MS = 86_400_000
/** Eski gecikme durum hesabına girmez; panelde ayrı gösterilir (179). */
const WINDOW_DAYS = 30

const SELECT = `
  id, student_id, due_date,
  assigned:homework_items(count),
  open:homework_items(count),
  marked:homework_items(count)
`

type Count = { count: number }[] | null

export type WorkloadBatchRow = {
  id: string
  student_id: string
  due_date: string
  assigned: Count
  open: Count
  marked: Count
}

export interface StudentWorkload {
  /** Teslim günü gelen iş (iptal hariç). */
  due: number
  /** Onlardan hâlâ gönderilmemiş olan. */
  overdue: number
  oldestOverdueDays: number | null
  /** Öğrenciden beklenen bütün iş; teslim günü gelmemiş olan da. */
  open: number
  /** Son günlerde öğrenci göndermeden öğretmenin "tamamlandı" işaretlediği. */
  markedByTeacher: number
}

export type Workloads = Map<string, StudentWorkload>

const none = (): StudentWorkload => ({ due: 0, overdue: 0, oldestOverdueDays: null, open: 0, markedByTeacher: 0 })
const countOf = (c: Count) => Number(c?.[0]?.count ?? 0)

export function workloadsFromBatches(rows: readonly WorkloadBatchRow[], now: Date): Workloads {
  const byStudent: Workloads = new Map()
  for (const row of rows) {
    const w = byStudent.get(row.student_id) ?? none()
    const open = countOf(row.open)
    w.open += open
    w.markedByTeacher += countOf(row.marked)
    if (isOverdue(row.due_date, now)) {
      w.due += countOf(row.assigned)
      w.overdue += open
      if (open > 0) w.oldestOverdueDays = Math.max(w.oldestOverdueDays ?? 0, overdueDays(row.due_date, now))
    }
    byStudent.set(row.student_id, w)
  }
  return byStudent
}

/** Haritada olmayan öğrencinin işi yoktur; harita yoksa bilinmiyordur. */
export function workloadOf(workloads: Workloads | null, studentId: string): StudentWorkload | null {
  return workloads && (workloads.get(studentId) ?? none())
}

/** Okunamazsa null: durum hesabı oranı uydurmaz (statusFromOperationRow). */
export async function loadStudentWorkloads(
  db: SupabaseClient,
  workspaceId: string,
  now: Date = new Date(),
  studentId?: string
): Promise<Workloads | null> {
  const since = localDateString(new Date(now.getTime() - WINDOW_DAYS * DAY_MS))
  const recentSince = new Date(now.getTime() - STATUS_THRESHOLDS.longSilenceDays * DAY_MS).toISOString()
  const rows = singleResult(
    await fetchAllRows((from, to) => {
      let query = db
        .from('homework_batches')
        .select(SELECT)
        .eq('workspace_id', workspaceId)
        .eq('status', 'active')
        .gte('due_date', since)
        .neq('assigned.status', 'cancelled')
        .eq('open.status', 'pending')
        // Öğrencinin kendi teslimi view'daki son teslim tarihinde sayılıyor;
        // bugün onaylanan ESKİ bir teslim yeni hareket değildir.
        .eq('marked.status', 'completed')
        .is('marked.submitted_at', null)
        .gte('marked.completed_at', recentSince)
      if (studentId) query = query.eq('student_id', studentId)
      return query.order('id').range(from, to)
    }),
    'student_workloads'
  )
  return rows.ok ? workloadsFromBatches((rows.data ?? []) as unknown as WorkloadBatchRow[], now) : null
}
