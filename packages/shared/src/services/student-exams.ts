import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { firstIssue, uuidSchema } from '../validation'
import { dbErrorToTr } from '../errors'
import { questionTotals, type ExamQuestionInput } from '../exam-paste'
import { parseOutcomeCode } from '../curriculum-catalog'

// OKUL SINAVI — kayıt, kapsam ve sonuç (İz Revize 3.0 · Ekran 1, 2).
// Web eylemleri ve ileride mobil aynı servisi kullanır. Yetki RLS'te
// (174: yalnız sahip ve öğretmen).
//
// Kurallar: bir sınav tek kayıt (sonuç sonradan aynı kayda eklenir);
// boş değer "bilinmiyor"dur, sıfır değil.

type Err = { error: string; success?: undefined }
type Ok<T = object> = ({ success: true; error?: undefined } & T) | Err

const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Geçerli bir tarih girin.')

const examSchema = z.object({
  studentId: uuidSchema,
  scopeId: uuidSchema,
  name: z.string().trim().min(1, 'Sınavın adını yazın.').max(120, 'Sınav adı en fazla 120 karakter olabilir.'),
  examDate: isoDate,
  topicIds: z.array(uuidSchema).max(100),
  /** Resmî müfredat temaları (188); verilmezse yazılmaz. */
  themeIds: z.array(uuidSchema).max(30).optional(),
})

/** Sınavı ve kapsamını kaydeder. Aynı sınav (öğrenci, ders, tarih, ad) varsa yenisi açılmaz. */
export async function createExam(
  db: SupabaseClient,
  ctx: { workspaceId: string; profileId: string },
  input: z.input<typeof examSchema>
): Promise<Ok<{ examId: string }>> {
  const parsed = examSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const v = parsed.data
  const { data, error } = await db
    .from('student_exams')
    .insert({
      workspace_id: ctx.workspaceId,
      student_id: v.studentId,
      scope_id: v.scopeId,
      name: v.name,
      exam_date: v.examDate,
      created_by_profile_id: ctx.profileId,
    })
    .select('id')
    .single()
  if (error) {
    if (error.code === '23505') return { error: 'Bu sınav zaten kayıtlı; sonucu mevcut kayda ekleyin.' }
    return { error: dbErrorToTr(error.message) }
  }
  const examId = (data as { id: string }).id
  const scope = await setExamScope(db, ctx.workspaceId, examId, v.topicIds)
  if (scope.error) return scope
  if (v.themeIds?.length) {
    const themes = await setExamThemes(db, ctx.workspaceId, examId, v.themeIds)
    if (themes.error) return themes
  }
  return { success: true, examId }
}

/** Sınavın kapsamı: öğretmenin onayladığı konular (tamamı yeniden yazılır). */
export async function setExamScope(db: SupabaseClient, workspaceId: string, examId: string, topicIds: string[]): Promise<Ok> {
  const ids = z.array(uuidSchema).max(100).safeParse(topicIds)
  if (!ids.success || !uuidSchema.safeParse(examId).success) return { error: 'Geçersiz kapsam.' }
  const del = await db.from('student_exam_topics').delete().eq('exam_id', examId)
  if (del.error) return { error: dbErrorToTr(del.error.message) }
  if (ids.data.length) {
    const ins = await db
      .from('student_exam_topics')
      .insert([...new Set(ids.data)].map(topic_id => ({ exam_id: examId, topic_id, workspace_id: workspaceId })))
    if (ins.error) return { error: dbErrorToTr(ins.error.message) }
  }
  return { success: true }
}

/** Sınavın resmî müfredat temaları (188; tamamı yeniden yazılır). */
export async function setExamThemes(db: SupabaseClient, workspaceId: string, examId: string, themeIds: string[]): Promise<Ok> {
  const ids = z.array(uuidSchema).max(30).safeParse(themeIds)
  if (!ids.success || !uuidSchema.safeParse(examId).success) return { error: 'Geçersiz tema seçimi.' }
  const del = await db.from('student_exam_themes').delete().eq('exam_id', examId)
  if (del.error) return { error: dbErrorToTr(del.error.message) }
  if (ids.data.length) {
    const ins = await db
      .from('student_exam_themes')
      .insert([...new Set(ids.data)].map(theme_id => ({ exam_id: examId, theme_id, workspace_id: workspaceId })))
    if (ins.error) return { error: dbErrorToTr(ins.error.message) }
  }
  return { success: true }
}

const questionSchema = z.object({
  questionNo: z.number().int().min(1).max(200),
  outcomeText: z.string().max(500).nullable(),
  maxPoints: z.number().positive(),
  points: z.number().min(0).nullable(),
  recommendationText: z.string().max(1000).nullable(),
  topicId: uuidSchema.nullable().optional(),
  /** Resmî öğrenme çıktısı (188). undefined: kolon yazılmaz (188 öncesi). */
  outcomeId: uuidSchema.nullable().optional(),
})

const resultSchema = z.object({
  examId: uuidSchema,
  score: z.number({ message: 'Puanı girin.' }).min(0, 'Puan negatif olamaz.').max(100, 'Puan 100\'ü geçemez.'),
  classAverage: z.number().min(0).max(100).nullable(),
  source: z.enum(['manual', 'OYSS']),
  filePath: z.string().max(300).nullable().optional(),
  /** undefined: döküm değişmez; []: döküm silinir. */
  questions: z.array(questionSchema).max(200).optional(),
})

export type ExamResultInput = z.input<typeof resultSchema>

/**
 * Sonucu AYNI kayda yazar. Zorunlu olan yalnız puan. Döküm toplamı puanla
 * tutmazsa kayıt yine yapılır, uyarı döner (öğretmen kontrol eder).
 */
export async function saveExamResult(
  db: SupabaseClient,
  workspaceId: string,
  input: ExamResultInput
): Promise<Ok<{ warning?: string }>> {
  const parsed = resultSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const v = parsed.data
  for (const q of v.questions ?? []) {
    if (q.points !== null && q.points > q.maxPoints) return { error: `${q.questionNo}. soruda alınan puan en yüksek puanı geçiyor.` }
  }
  const nos = (v.questions ?? []).map(q => q.questionNo)
  if (new Set(nos).size !== nos.length) return { error: 'Aynı soru numarası iki kez girilmiş.' }

  const patch: Record<string, unknown> = { score: v.score, class_average: v.classAverage, source: v.source }
  if (v.filePath !== undefined) patch.file_path = v.filePath
  const upd = await db.from('student_exams').update(patch).eq('id', v.examId)
  if (upd.error) return { error: dbErrorToTr(upd.error.message) }

  if (v.questions !== undefined) {
    const del = await db.from('student_exam_questions').delete().eq('exam_id', v.examId)
    if (del.error) return { error: dbErrorToTr(del.error.message) }
    if (v.questions.length) {
      // Müfredat kolonları yalnız arayüz çıktı seçimi gönderdiyse yazılır:
      // 188 uygulanmamış bir veritabanında kayıt yine çalışır.
      const withOutcomes = v.questions.some(q => q.outcomeId !== undefined)
      const ins = await db.from('student_exam_questions').insert(
        v.questions.map(q => ({
          ...(withOutcomes
            ? { outcome_id: q.outcomeId ?? null, outcome_code: parseOutcomeCode(q.outcomeText)?.code ?? null }
            : {}),
          exam_id: v.examId,
          workspace_id: workspaceId,
          question_no: q.questionNo,
          outcome_text: q.outcomeText,
          max_points: q.maxPoints,
          points: q.points,
          topic_id: q.topicId ?? null,
          recommendation_text: q.recommendationText,
        }))
      )
      if (ins.error) return { error: dbErrorToTr(ins.error.message) }
    }
  }

  const totals = questionTotals((v.questions ?? []) as ExamQuestionInput[])
  const warning =
    v.questions?.length && totals.got !== null && Math.abs(totals.got - v.score) > 0.01
      ? `Soru dökümünün toplamı (${totals.got}) puanla (${v.score}) tutmuyor; kontrol edin.`
      : undefined
  return { success: true, warning }
}

export async function deleteExam(db: SupabaseClient, examId: string): Promise<Ok> {
  if (!uuidSchema.safeParse(examId).success) return { error: 'Geçersiz sınav.' }
  const { error } = await db.from('student_exams').delete().eq('id', examId)
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}
