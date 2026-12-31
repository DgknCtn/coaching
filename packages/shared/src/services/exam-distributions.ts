import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { firstIssue, uuidSchema } from '../validation'
import { dbErrorToTr } from '../errors'

// OKULUN / ÖĞRETMENİN KENDİ DAĞILIMI (207). Platform (MEB) dağılımları
// buradan değişmez. Silme yok: kaldırılan dağılım arşive alınır.

type Ok<T = object> = ({ success: true; error?: undefined } & T) | { error: string; success?: undefined }

const schema = z.object({
  id: uuidSchema.nullable(),
  name: z.string().trim().min(1, 'Dağılımın adını yazın.').max(160),
  kind: z.enum(['okul', 'ogretmen']),
  schoolYear: z.string().regex(/^20\d{2}-20\d{2}$/, 'Eğitim yılını seçin.'),
  grade: z.number({ message: 'Sınıfı seçin.' }).int().min(1).max(12),
  subject: z.string().trim().min(1, 'Dersi yazın.').max(80),
  term: z.union([z.literal(1), z.literal(2)]).nullable(),
  examNo: z.number().int().min(1).max(5).nullable(),
  examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  source: z.string().trim().max(200).nullable(),
  sourceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  rows: z
    .array(
      z.object({
        label: z.string().trim().min(1, 'Konu adı boş olamaz.').max(300),
        themeId: uuidSchema.nullable(),
        outcomeId: uuidSchema.nullable(),
        topicId: uuidSchema.nullable(),
        questions: z.number({ message: 'Her konunun soru sayısını yazın.' }).int('Soru sayısı tam sayı olmalı.').min(0).max(200),
      })
    )
    .min(1, 'En az bir konu ekleyin.')
    .max(100),
})
export type ExamDistributionInput = z.input<typeof schema>

export async function saveExamDistribution(db: SupabaseClient, workspaceId: string, input: ExamDistributionInput): Promise<Ok<{ id: string }>> {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const v = parsed.data
  const { data, error } = await db.rpc('save_exam_distribution', {
    p_workspace_id: workspaceId,
    p_id: v.id,
    p_data: {
      name: v.name, kind: v.kind, school_year: v.schoolYear, grade: v.grade, subject: v.subject, term: v.term, exam_no: v.examNo,
      exam_date: v.examDate, source: v.source, source_date: v.sourceDate,
      rows: v.rows.map(r => ({ label: r.label, theme_id: r.themeId, outcome_id: r.outcomeId, topic_id: r.topicId, questions: r.questions })),
    },
  })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true, id: data as string }
}

export async function setExamDistributionActive(db: SupabaseClient, workspaceId: string, id: string, active: boolean): Promise<Ok> {
  if (!uuidSchema.safeParse(id).success) return { error: 'Geçersiz dağılım.' }
  const { error } = await db.from('exam_distributions').update({ active }).eq('id', id).eq('workspace_id', workspaceId)
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}
