import {
  computeStudentStatus,
  expectedProgressPercent,
  type StatusResult,
  type StudentStatus,
} from './student-status'
import type { StudentWorkload } from './loaders/student-workload'

// ============================================================
// OPERASYON SATIRINDAN ÖĞRENCİ DURUMU — TEK YER
//
// `teacher_student_operation_view` ve `student-workload` yalnız GİRDİLERİ
// döndürür; durum `computeStudentStatus` ile hesaplanır. Eşikler SQL'e
// gömülmedi ki ayarlanabilir kalsınlar. Web paneli, Öğrenciler listesi ve
// mobil aynı satırdan aynı fonksiyonla hesaplar.
// ============================================================

/** Durum hesabının okuduğu operasyon view sütunları. */
export interface OperationStatusRow {
  weekly_flow_id: string | null
  flow_started_at: string | null
  flow_due_at: string | null
  weekly_total: number | null
  weekly_submitted: number | null
  weekly_submitted_percent: number | null
  approval_pending_count: number | null
  overdue_work_count: number | null
  next_contact_at: string | null
  submission_cutoff_at: string | null
  status_update_due_at: string | null
  last_check_in_at: string | null
  days_since_real_work: number | null
  last_planning_at: string | null
  last_academic_note_at: string | null
}

const DAY_MS = 86_400_000

/**
 * Bekleyen işi varken kaç gündür çalışma yok; "Takip Gerekenler" de bunu okur.
 *
 * Null: sessizlik ölçülemez ya da öğrenciye yazılmaz. Teslimi onay bekleyen,
 * bekleyen işi olmayan ya da işini derste öğretmene işaretleten öğrenci
 * sessiz değildir.
 */
export function silentDaysFromRow(s: OperationStatusRow, work: StudentWorkload | null): number | null {
  if (Number(s.approval_pending_count ?? 0) > 0) return null
  const hasOpenWork = work
    ? work.open > 0
    : Number(s.overdue_work_count ?? 0) > 0 || Number(s.weekly_total ?? 0) > Number(s.weekly_submitted ?? 0)
  if (!hasOpenWork || (work?.markedByTeacher ?? 0) > 0) return null
  return s.days_since_real_work ?? null
}

/** `work` null: verilen iş okunamadı; gecikme görünür ama oranı uydurulmaz. */
export function statusFromOperationRow(s: OperationStatusRow, work: StudentWorkload | null, now: Date): StatusResult {
  const daysSince = (at: string | null) => (at === null ? null : Math.floor((now.getTime() - new Date(at).getTime()) / DAY_MS))
  const signs = [s.last_planning_at, s.last_academic_note_at, s.last_check_in_at].map(daysSince).filter((d): d is number => d !== null)
  const overdueCount = Number(s.overdue_work_count ?? 0)
  return computeStudentStatus({
    pendingApproval: Number(s.approval_pending_count ?? 0),
    hasPlan: s.weekly_flow_id !== null,
    plannedItems: Number(s.weekly_total ?? 0),
    daysSincePlanEnd: daysSince(s.flow_due_at),
    submittedPercent: Number(s.weekly_submitted_percent ?? 0),
    expectedPercent: expectedProgressPercent({
      startedAt: s.flow_started_at ? new Date(s.flow_started_at) : null,
      submissionCutoffAt: s.submission_cutoff_at ? new Date(s.submission_cutoff_at) : null,
      now,
    }),
    msToNextContact: s.next_contact_at ? new Date(s.next_contact_at).getTime() - now.getTime() : null,
    overdue: work
      ? { count: work.overdue, due: work.due, oldestDays: work.oldestOverdueDays }
      : { count: overdueCount, due: null, oldestDays: null },
    checkInOverdueHours: s.status_update_due_at
      ? Math.max(0, (now.getTime() - new Date(s.status_update_due_at).getTime()) / 3_600_000)
      : 0,
    silentDays: silentDaysFromRow(s, work),
    lastSignDays: signs.length > 0 ? Math.min(...signs) : null,
  })
}

/**
 * Müdahale kaydına yazılan durum. `interventions.opened_status` (118) yalnız
 * ilk dört durumu kabul ediyor; yeni ikisi "Takip Et" yazılır, asıl neden
 * `opened_signals` içinde olduğu gibi durur.
 */
export function recordableStatus(status: StudentStatus): 'yolunda' | 'takip_et' | 'geride' | 'mudahale' {
  return status === 'onay_bekliyor' || status === 'plan_yok' ? 'takip_et' : status
}
