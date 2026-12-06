import type { SupabaseClient } from '@supabase/supabase-js'
import { firstIssue, uuidSchema } from '../validation'
import { dbErrorToTr } from '../errors'
import { mockExamSchema, type MockExamInput } from '../mock-exams'

// DENEME SINAVI — kayıt ve silme (181, S4-1). Yetki RLS'te: sahip ve
// öğretmen yazar, veli yalnız okur. Net veritabanında üretilir; burada
// yalnız D/Y/B yazılır.

type Err = { error: string; success?: undefined }
type Ok<T = object> = ({ success: true; error?: undefined } & T) | Err

export type MockExamInputArg = MockExamInput

/**
 * Denemeyi ve ders satırlarını kaydeder. Ders satırları yazılamazsa
 * deneme de geri silinir: başlığı olup dersi olmayan karne kalmasın.
 * Boş satırlar (D=Y=B=0) kaydedilmez — o ders çözülmemiş demektir.
 */
export async function createMockExam(
  db: SupabaseClient,
  ctx: { workspaceId: string; profileId: string },
  input: MockExamInput
): Promise<Ok<{ examId: string }>> {
  const filled = { ...input, subjects: input.subjects.filter(s => s.correct + s.wrong + s.blank > 0) }
  const parsed = mockExamSchema.safeParse(filled)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const v = parsed.data

  const { data, error } = await db
    .from('student_mock_exams')
    .insert({
      workspace_id: ctx.workspaceId,
      student_id: v.studentId,
      exam_type: v.examType,
      name: v.name,
      exam_date: v.examDate,
      target_net: v.targetNet,
      created_by_profile_id: ctx.profileId,
    })
    .select('id')
    .single()
  if (error) {
    if (error.code === '23505') return { error: 'Bu deneme bu tarihte zaten kayıtlı.' }
    return { error: dbErrorToTr(error.message) }
  }

  const examId = (data as { id: string }).id
  const { error: rowError } = await db.from('student_mock_exam_subjects').insert(
    v.subjects.map(s => ({
      mock_exam_id: examId,
      exam_type: v.examType,
      workspace_id: ctx.workspaceId,
      subject: s.subject,
      correct: s.correct,
      wrong: s.wrong,
      blank: s.blank,
    }))
  )
  if (rowError) {
    await db.from('student_mock_exams').delete().eq('id', examId)
    return { error: dbErrorToTr(rowError.message) }
  }
  return { success: true, examId }
}

export async function deleteMockExam(db: SupabaseClient, examId: string): Promise<Ok> {
  if (!uuidSchema.safeParse(examId).success) return { error: 'Geçersiz deneme.' }
  const { error } = await db.from('student_mock_exams').delete().eq('id', examId)
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}
