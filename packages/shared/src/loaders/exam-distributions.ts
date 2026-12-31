import type { SupabaseClient } from '@supabase/supabase-js'
import type { DistributionKind, ExamDistribution, ExamRow, RowsMode } from '../exam-distribution'
import type { StudentExam } from './student-exams'

// SINAV KONU DAĞILIMLARI (207). Tablo yoksa available=false: ekranlar
// dağılımsız çalışır.

type Raw = Record<string, unknown>

export async function loadExamDistributions(
  db: SupabaseClient,
  filter: { grade?: number | null; schoolYear?: string; includeInactive?: boolean; platformOnly?: boolean } = {}
): Promise<{ available: boolean; distributions: ExamDistribution[] }> {
  let q = db
    .from('exam_distributions')
    .select(
      'id, workspace_id, name, kind, school_year, grade, subject, term, exam_no, scenario_no, exam_date, source, source_date, active, exam_distribution_rows(ord, label, theme_id, outcome_id, outcome_code, topic_id, questions)'
    )
    .eq('exam_type', 'okul_yazilisi')
    .order('school_year', { ascending: false })
    .order('grade')
    .order('term')
    .order('exam_no')
    .order('scenario_no')
    .order('id')
  if (!filter.includeInactive) q = q.eq('active', true)
  if (filter.grade) q = q.or(`grade.eq.${Number(filter.grade)},grade.is.null`)
  if (filter.schoolYear) q = q.eq('school_year', filter.schoolYear)
  if (filter.platformOnly) q = q.is('workspace_id', null)
  const { data, error } = await q
  if (error) return { available: false, distributions: [] }
  return {
    available: true,
    distributions: ((data ?? []) as Raw[]).map(d => ({
      id: d.id as string,
      workspaceId: (d.workspace_id as string | null) ?? null,
      name: d.name as string,
      kind: d.kind as DistributionKind,
      schoolYear: d.school_year as string,
      grade: (d.grade as number | null) ?? null,
      subject: d.subject as string,
      term: (d.term as number | null) ?? null,
      examNo: (d.exam_no as number | null) ?? null,
      scenarioNo: (d.scenario_no as number | null) ?? null,
      examDate: (d.exam_date as string | null) ?? null,
      source: (d.source as string | null) ?? null,
      sourceDate: (d.source_date as string | null) ?? null,
      active: d.active as boolean,
      rows: ((d.exam_distribution_rows as Raw[] | null) ?? [])
        .sort((a, b) => Number(a.ord) - Number(b.ord))
        .map(r => ({
          label: r.label as string,
          themeId: (r.theme_id as string | null) ?? null,
          outcomeId: (r.outcome_id as string | null) ?? null,
          outcomeCode: (r.outcome_code as string | null) ?? null,
          topicId: (r.topic_id as string | null) ?? null,
          questions: Number(r.questions),
        })),
    })),
  }
}

export interface ExamPlan {
  term: 1 | 2 | null
  examNo: number | null
  makeupOf: string | null
  distributionId: string | null
  rowsMode: RowsMode | null
  rowsSource: string | null
  rows: ExamRow[]
}
export type PlannedExam = StudentExam & ExamPlan

const EMPTY: ExamPlan = { term: null, examNo: null, makeupOf: null, distributionId: null, rowsMode: null, rowsSource: null, rows: [] }

/** Sınavın dönemi, yazılısı ve kendi konu satırları (207). */
export async function attachExamPlan(db: SupabaseClient, exams: StudentExam[]): Promise<{ available: boolean; exams: PlannedExam[] }> {
  const plain = exams.map(e => ({ ...e, ...EMPTY }))
  if (exams.length === 0) return { available: true, exams: plain }
  const { data, error } = await db
    .from('student_exams')
    .select(
      'id, term, exam_no, makeup_of, distribution_id, rows_mode, rows_source, student_exam_rows(ord, label, theme_id, outcome_id, outcome_code, topic_id, questions, scenario_hits, scenario_total)'
    )
    .in('id', exams.map(e => e.id))
  if (error) return { available: false, exams: plain }
  const byId = new Map(((data ?? []) as Raw[]).map(r => [r.id as string, r]))
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v))
  return {
    available: true,
    exams: exams.map(e => {
      const r = byId.get(e.id)
      if (!r) return { ...e, ...EMPTY }
      return {
        ...e,
        term: r.term as 1 | 2 | null,
        examNo: num(r.exam_no),
        makeupOf: r.makeup_of as string | null,
        distributionId: r.distribution_id as string | null,
        rowsMode: r.rows_mode as RowsMode | null,
        rowsSource: r.rows_source as string | null,
        rows: ((r.student_exam_rows as Raw[] | null) ?? [])
          .sort((a, b) => Number(a.ord) - Number(b.ord))
          .map(x => ({
            label: x.label as string,
            themeId: x.theme_id as string | null,
            outcomeId: x.outcome_id as string | null,
            outcomeCode: x.outcome_code as string | null,
            topicId: x.topic_id as string | null,
            questions: num(x.questions),
            scenarioHits: num(x.scenario_hits),
            scenarioTotal: num(x.scenario_total),
          })),
      }
    }),
  }
}
