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
  /** Resmî öğrenme çıktısı (188); bağ yoksa ya da tablo yoksa null. */
  outcomeId?: string | null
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
  /** Resmî müfredat temaları (188). */
  themeIds?: string[]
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
 * RESMÎ MÜFREDAT BAĞLARI (188): sınav temaları ve soru → çıktı. Ayrı
 * sorguda, çünkü 188 uygulanmamışsa sayfa bozulmamalı: tablo/kolon yoksa
 * available=false ve sınavlar olduğu gibi döner.
 */
export async function attachExamCurriculum(
  db: SupabaseClient,
  exams: StudentExam[]
): Promise<{ available: boolean; exams: StudentExam[] }> {
  if (exams.length === 0) return { available: true, exams }
  const ids = exams.map(e => e.id)
  const [themes, questions] = await Promise.all([
    db.from('student_exam_themes').select('exam_id, theme_id').in('exam_id', ids),
    db.from('student_exam_questions').select('exam_id, question_no, outcome_id').in('exam_id', ids),
  ])
  if (themes.error || questions.error) return { available: false, exams }
  const themesByExam = new Map<string, string[]>()
  for (const t of (themes.data ?? []) as { exam_id: string; theme_id: string }[]) {
    themesByExam.set(t.exam_id, [...(themesByExam.get(t.exam_id) ?? []), t.theme_id])
  }
  const outcomeOf = new Map(
    ((questions.data ?? []) as { exam_id: string; question_no: number; outcome_id: string | null }[]).map(q => [
      `${q.exam_id}:${q.question_no}`,
      q.outcome_id,
    ])
  )
  return {
    available: true,
    exams: exams.map(e => ({
      ...e,
      themeIds: themesByExam.get(e.id) ?? [],
      questions: e.questions.map(q => ({ ...q, outcomeId: outcomeOf.get(`${e.id}:${q.questionNo}`) ?? null })),
    })),
  }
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
