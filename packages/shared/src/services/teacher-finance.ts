import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { PAYMENT_METHODS } from '../finance'
import { firstIssue, uuidSchema } from '../validation'
import { dbErrorToTr } from '../errors'

// FİNANS YAZMA — web /teacher/finans eylemleri ve mobil için ortak.
// Finans aynı alandaki diğer öğretmenlere kapalı (066); burada da sahip
// denetimi var, asıl yetki RPC'lerde.

export type FinanceCtx = { role: string }
type Result = { success: true; error?: undefined } | { error: string; success?: undefined }

export const FINANCE_DENIED = 'Finans kayıtlarını yalnız çalışma alanı sahibi yönetebilir.'

const kurusSchema = z
  .number({ message: 'Geçerli bir tutar girin.' })
  .int('Tutar tam sayı olmalı.')
  .min(0, 'Tutar negatif olamaz.')
  .max(100_000_000, 'Tutar çok yüksek.')
const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Geçerli bir tarih girin.')

export const paymentV2Schema = z.object({
  studentId: uuidSchema,
  paidOn: isoDate,
  amountKurus: kurusSchema.min(1, 'Tutar sıfırdan büyük olmalı.'),
  method: z.enum(PAYMENT_METHODS, { message: 'Geçersiz ödeme yöntemi.' }),
  account: z.string().trim().max(80).optional().or(z.literal('')),
  /** 'YYYY-MM' — boşsa bakiyeye (en eski açık alacaktan) uygulanır. */
  appliesToMonth: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional()
    .or(z.literal('')),
  note: z.string().trim().max(500).optional().or(z.literal('')),
})

/** Tahsilat ekleme (M1.0-02 §7). */
export async function addPayment(db: SupabaseClient, ctx: FinanceCtx, input: z.input<typeof paymentV2Schema>): Promise<Result> {
  const parsed = paymentV2Schema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  if (ctx.role !== 'owner') return { error: FINANCE_DENIED }
  const v = parsed.data
  const { error } = await db.rpc('add_finance_payment_v2', {
    p_student_id: v.studentId,
    p_paid_on: v.paidOn,
    p_amount_kurus: v.amountKurus,
    p_method: v.method,
    p_account: v.account || null,
    p_applies_to_month: v.appliesToMonth ? `${v.appliesToMonth}-01` : null,
    p_note: v.note || null,
  })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}

/** Velinin ödeme bildirimini siler (deftere yazılmış tahsilat ayrı kalır). */
export async function deletePaymentNotice(db: SupabaseClient, ctx: FinanceCtx, noticeId: string): Promise<Result> {
  const parsed = uuidSchema.safeParse(noticeId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  if (ctx.role !== 'owner') return { error: FINANCE_DENIED }
  const { error } = await db.rpc('delete_payment_notice', { p_notice_id: parsed.data })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}
