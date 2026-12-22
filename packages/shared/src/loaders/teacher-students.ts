import type { SupabaseClient } from '@supabase/supabase-js'
import { statusFromOperationRow, type OperationStatusRow } from '../operation-status'
import type { StudentStatus } from '../student-status'
import { loadStudentTags, type StudentTag } from '../student-tags'
import { loadStudentWorkloads, workloadOf } from './student-workload'

// ÖĞRETMENİN ÖĞRENCİ LİSTESİ — web (/teacher/students) ve mobil (Öğrenciler)
// aynı kaynak (teacher_student_operation_view) ve aynı durum hesabı
// (statusFromOperationRow). Arşivdekiler ayrı.

export type TeacherStudentRow = {
  student_id: string
  student_full_name: string
  exam_type: string | null
  grade_level: string | null
  weeklyTotal: number
  weeklySubmitted: number
  overdue: number
  completion: number | null
  status: StudentStatus
  signals: string[]
  tags: StudentTag[]
}

type OperationRow = OperationStatusRow & {
  student_id: string
  student_full_name: string
  exam_type: string | null
  grade_level: string | null
  weekly_total: number | null
  weekly_submitted: number | null
}

export async function loadTeacherStudents(db: SupabaseClient, workspaceId: string, now: Date = new Date()) {
  const [operationRes, progressRes, archivedRes, workloads] = await Promise.all([
    db.from('teacher_student_operation_view').select('*').eq('workspace_id', workspaceId).order('student_full_name').limit(500),
    db.from('teacher_student_overview_view').select('student_id, completion_percentage').eq('workspace_id', workspaceId).limit(500),
    db
      .from('students')
      .select('id, full_name, exam_type, grade_level, archived_at')
      .eq('workspace_id', workspaceId)
      .eq('status', 'archived')
      .order('archived_at', { ascending: false, nullsFirst: false })
      .limit(500),
    loadStudentWorkloads(db, workspaceId, now),
  ])
  if (operationRes.error) throw operationRes.error
  const completionById = new Map<string, number>(
    progressRes.error ? [] : (progressRes.data ?? []).map(p => [p.student_id as string, Number(p.completion_percentage ?? 0)])
  )
  const tagData = await loadStudentTags(db, workspaceId)
  const tagById = new Map((tagData?.tags ?? []).map(t => [t.id, t]))
  const rows: TeacherStudentRow[] = ((operationRes.data ?? []) as OperationRow[]).map(s => {
    const computed = statusFromOperationRow(s, workloadOf(workloads, s.student_id), now)
    return {
      student_id: s.student_id,
      student_full_name: s.student_full_name,
      exam_type: s.exam_type,
      grade_level: s.grade_level,
      weeklyTotal: Number(s.weekly_total ?? 0),
      weeklySubmitted: Number(s.weekly_submitted ?? 0),
      overdue: Number(s.overdue_work_count ?? 0),
      completion: progressRes.error ? null : (completionById.get(s.student_id) ?? 0),
      status: computed.status,
      signals: computed.signals as string[],
      tags: (tagData?.byStudent.get(s.student_id) ?? []).map(id => tagById.get(id)).filter((t): t is StudentTag => !!t),
    }
  })
  const archived = (archivedRes.data ?? []).map(s => ({
    id: s.id as string,
    fullName: s.full_name as string,
    detail: [s.exam_type, s.grade_level].filter(Boolean).join(' · '),
    archivedAt: (s.archived_at as string | null) ?? null,
  }))
  return { rows, archived, tags: tagData?.tags ?? [] }
}
