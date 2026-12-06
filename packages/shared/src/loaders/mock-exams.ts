import type { SupabaseClient } from '@supabase/supabase-js'
import { MOCK_SUBJECTS, subjectLabel, type MockExamType } from '../mock-exams'

// ÖĞRENCİNİN DENEME KARNESİ (181, S4-1). Öğretmen ve veli ekranı aynı
// yükleyiciyi kullanır; RLS hangisinin ne göreceğini belirler.

export interface MockExamSubjectRow {
  subject: string
  label: string
  correct: number
  wrong: number
  blank: number
  net: number
}

export interface MockExam {
  id: string
  examType: MockExamType
  name: string
  examDate: string
  targetNet: number | null
  totalNet: number
  subjects: MockExamSubjectRow[]
}

export type MockExamsResult = { available: true; exams: MockExam[] } | { available: false; exams: [] }

/**
 * Tarihe göre yeniden eskiye. Tablo henüz yoksa (181 uygulanmamış:
 * 42P01) bölüm gizlenir, sayfa çökmez; başka hata yukarı fırlatılır.
 */
export async function loadMockExams(db: SupabaseClient, studentId: string): Promise<MockExamsResult> {
  const { data, error } = await db
    .from('student_mock_exams')
    .select('id, exam_type, name, exam_date, target_net, student_mock_exam_subjects(subject, correct, wrong, blank, net)')
    .eq('student_id', studentId)
    .order('exam_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') return { available: false, exams: [] }
    throw error
  }
  const exams = ((data ?? []) as Record<string, unknown>[]).map(r => {
    const type = r.exam_type as MockExamType
    const order = MOCK_SUBJECTS[type]?.map(s => s.key) ?? []
    const subjects = ((r.student_mock_exam_subjects as Record<string, unknown>[] | null) ?? [])
      .map(s => ({
        subject: s.subject as string,
        label: subjectLabel(type, s.subject as string),
        correct: Number(s.correct),
        wrong: Number(s.wrong),
        blank: Number(s.blank),
        net: Number(s.net),
      }))
      .sort((a, b) => order.indexOf(a.subject) - order.indexOf(b.subject))
    return {
      id: r.id as string,
      examType: type,
      name: r.name as string,
      examDate: r.exam_date as string,
      targetNet: r.target_net === null || r.target_net === undefined ? null : Number(r.target_net),
      totalNet: Math.round(subjects.reduce((sum, s) => sum + s.net, 0) * 100) / 100,
      subjects,
    }
  })
  return { available: true, exams }
}

/** Aynı türdeki son N deneme, eskiden yeniye (trend için). */
export function trendFor(exams: MockExam[], type: MockExamType, limit = 6): MockExam[] {
  return exams.filter(e => e.examType === type).slice(0, limit).reverse()
}
