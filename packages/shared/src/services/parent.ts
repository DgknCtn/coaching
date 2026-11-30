import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { firstIssue, uuidSchema } from '../validation'
import { dbErrorToTr } from '../errors'

// VELİ İŞLEMİ — "Ödeme yaptım" bildirimi (R7-04 Rev.3 §8). Web ve mobil için
// TEK uygulama. Bu, öğretmene yapılan GERÇEK ders ödemesinin bildirimidir;
// uygulama içi satın alma değildir. Kayıt öğretmen onaylayınca ödemeye
// dönüşür (create_payment_notice RPC, veli bağının denetimi orada da var).

const noticeSchema = z.object({
  studentId: uuidSchema,
  monthStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Geçersiz ay.'),
  note: z.string().trim().max(500, 'Not en fazla 500 karakter olabilir.').optional(),
})

export async function createPaymentNotice(
  db: SupabaseClient,
  linkedStudentIds: readonly string[],
  studentId: string,
  monthStart: string,
  note?: string
): Promise<{ success: true; error?: undefined } | { error: string; success?: undefined }> {
  const parsed = noticeSchema.safeParse({ studentId, monthStart, note })
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  if (!linkedStudentIds.includes(parsed.data.studentId)) return { error: 'Bu öğrenci size bağlı değil.' }
  const { error } = await db.rpc('create_payment_notice', {
    p_student_id: parsed.data.studentId,
    p_month_start: parsed.data.monthStart,
    p_note: parsed.data.note || null,
  })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}
