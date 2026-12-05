import type { SupabaseClient } from '@supabase/supabase-js'

// ÖĞRENCİNİN OKUL SINAVLARI ve KAPSAM ÖNERİSİ (İz Revize 3.0 · Ekran 1, 3).

type Nested<T> = T | T[] | null
const one = <T,>(v: Nested<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

export interface ExamQuestion {
  questionNo: number
  outcomeText: string | null
  maxPoints: number
  points: number | null
  topicId: string | null
  recommendationText: string | null
}

export interface StudentExam {
  id: string
  scopeId: string
  scopeName: string
  name: string
  examDate: string
  score: number | null
  maxScore: number
  classAverage: number | null
  source: 'manual' | 'OYSS' | null
  filePath: string | null
  topicIds: string[]
  questions: ExamQuestion[]
}

const n = (v: unknown) => (v === null || v === undefined ? null : Number(v))

export async function loadStudentExams(db: SupabaseClient, workspaceId: string, studentId: string): Promise<StudentExam[]> {
  const { data, error } = await db
    .from('student_exams')
    .select(
      'id, scope_id, name, exam_date, score, max_score, class_average, source, file_path, academic_scopes(name), student_exam_topics(topic_id), student_exam_questions(question_no, outcome_text, max_points, points, topic_id, recommendation_text)'
    )
    .eq('workspace_id', workspaceId)
    .eq('student_id', studentId)
    .order('exam_date', { ascending: false })
  if (error) throw error
  return ((data ?? []) as Record<string, unknown>[]).map(r => ({
    id: r.id as string,
    scopeId: r.scope_id as string,
    scopeName: one(r.academic_scopes as Nested<{ name: string }>)?.name ?? 'Ders',
    name: r.name as string,
    examDate: r.exam_date as string,
    score: n(r.score),
    maxScore: Number(r.max_score ?? 100),
    classAverage: n(r.class_average),
    source: (r.source as StudentExam['source']) ?? null,
    filePath: (r.file_path as string | null) ?? null,
    topicIds: ((r.student_exam_topics as { topic_id: string }[] | null) ?? []).map(t => t.topic_id),
    questions: ((r.student_exam_questions as Record<string, unknown>[] | null) ?? [])
      .map(q => ({
        questionNo: Number(q.question_no),
        outcomeText: (q.outcome_text as string | null) ?? null,
        maxPoints: Number(q.max_points),
        points: n(q.points),
        topicId: (q.topic_id as string | null) ?? null,
        recommendationText: (q.recommendation_text as string | null) ?? null,
      }))
      .sort((a, b) => a.questionNo - b.questionNo),
  }))
}

/**
 * Kapsam önerisi: öğrencinin bu dersteki müfredat konuları, plan sırasıyla.
 * Planı sınavdan en az SCOPE_BUFFER_DAYS önce biten konular işaretli gelir;
 * öğretmen ekler ya da çıkarır. (Örnek: 5 Kasım sınavında 1 Kasım'da biten
 * 4. konu işaretli gelmez — sınav haftası tekrar ve sınav konusu değildir.
 * Varsayım; Burak'la teyit edilecek.)
 */
export const SCOPE_BUFFER_DAYS = 7

export interface ScopeSuggestion {
  topicId: string
  name: string
  startDate: string
  endDate: string
  suggested: boolean
}

export function suggestScope(
  items: readonly { topicId: string; name: string; startDate: string; endDate: string }[],
  examDate: string
): ScopeSuggestion[] {
  const cutoff = new Date(`${examDate}T00:00:00Z`)
  cutoff.setUTCDate(cutoff.getUTCDate() - SCOPE_BUFFER_DAYS)
  const limit = cutoff.toISOString().slice(0, 10)
  const seen = new Set<string>()
  return items
    .filter(i => (seen.has(i.topicId) ? false : (seen.add(i.topicId), true)))
    .map(i => ({ ...i, suggested: i.endDate <= limit }))
}

export async function loadScopeCandidates(db: SupabaseClient, workspaceId: string, studentId: string) {
  const { data, error } = await db
    .from('student_curriculum_items')
    .select('scope_id, topic_id, start_date, end_date, topics(name), academic_scopes(name)')
    .eq('workspace_id', workspaceId)
    .eq('student_id', studentId)
    .order('sort_order')
  if (error) throw error
  const scopes = new Map<string, { id: string; name: string; items: { topicId: string; name: string; startDate: string; endDate: string }[] }>()
  for (const r of (data ?? []) as Record<string, unknown>[]) {
    const sid = r.scope_id as string
    if (!scopes.has(sid)) scopes.set(sid, { id: sid, name: one(r.academic_scopes as Nested<{ name: string }>)?.name ?? 'Ders', items: [] })
    scopes.get(sid)!.items.push({
      topicId: r.topic_id as string,
      name: one(r.topics as Nested<{ name: string }>)?.name ?? 'Konu',
      startDate: r.start_date as string,
      endDate: r.end_date as string,
    })
  }
  return [...scopes.values()].sort((a, b) => a.name.localeCompare(b.name, 'tr'))
}
