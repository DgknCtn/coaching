'use server'

// Kaynak Haritası toplu akademik işlemleri (R6-03).
//
// Üç işlem de 028'deki RPC'lere delege eder. Yetki kontrolü, idempotenlik ve
// "hangi statü hangi işleme uygun" kuralı orada, tek yerde durur; burası
// yalnız girdiyi doğrular ve sonucu Türkçeleştirir.
//
// Not: "Onayla" ile "Tamamlandı Olarak İşle" aynı işlem DEĞİLDİR. İlki
// öğrenci gönderimini onaylar, ikincisi eğitmenin doğrudan akademik kayıt
// yetkisidir; ikisi test_completions.source alanında ayrışır.

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { undoableClient } from '@/lib/undo'
import { getTeacherContext } from '@/lib/workspace'
import { uuidSchema, firstIssue } from '@/lib/validation'
import { dbErrorToTr } from '@/lib/auth-errors'

// Sayfa takipli kitapta bir bölüm yüzlerce sayfa taşıyabilir; sınır cömert
// ama sınırsız değil (target-actions.ts'teki unitIds sınırıyla aynı).
const bulkSchema = z.object({
  assignmentId: uuidSchema,
  unitIds: z.array(uuidSchema).min(1, 'En az bir çalışma seçin.').max(2000),
  /**
   * Çalışmanın GERÇEKTEN yapıldığı gün (R5.1). Manuel tamamlamada bu alan
   * kritik: "bunları geçen ay bitirmişti" denen iş bugüne yazılırsa Koruma
   * Havuzu'nun son temas hesabı sistematik olarak yanlış olur.
   * Verilmezse RPC bugünü kullanır.
   */
  studiedOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Geçerli bir tarih seçin.')
    .optional()
    .or(z.literal('')),
})

type BulkInput = { assignmentId: string; unitIds: string[]; studiedOn?: string }

/** İşlem sonrası harita, sayaçlar ve tempo anında güncellenmeli (§11). */
function revalidate(studentId: string, bookId: string) {
  revalidatePath(`/teacher/students/${studentId}/books/${bookId}`)
  revalidatePath(`/teacher/students/${studentId}`)
  revalidatePath('/teacher/tasks')
  revalidatePath('/teacher')
}

async function callBulkRpc(
  fn: 'mark_units_done_before' | 'complete_units_manually' | 'approve_units_bulk' | 'revert_units_completion',
  studentId: string,
  bookId: string,
  input: BulkInput,
  undoId?: string
) {
  const parsed = bulkSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }

  await getTeacherContext()
  const { supabase, ready } = await undoableClient(undoId)

  // studied_on yalnız manuel tamamlamada anlamlı: onay ve geri alma
  // tarihlerini kalemin kendi beyanından alır.
  const args: Record<string, unknown> = {
    p_student_book_assignment_id: parsed.data.assignmentId,
    p_book_test_ids: parsed.data.unitIds,
  }
  if (fn === 'complete_units_manually') {
    args.p_studied_on = parsed.data.studiedOn || null
  }

  const { data, error } = await supabase.rpc(fn, args)

  // 205 uygulanmadan önce işlev yok; neyin eksik olduğu söylenir.
  if (error?.code === 'PGRST202') return { error: 'Önceden yapılmış kaydı henüz kullanılamıyor; veritabanı güncellemesi bekleniyor.' }
  if (error) return { error: dbErrorToTr(error.message) }

  revalidate(studentId, bookId)
  return { success: true, result: (data ?? {}) as Record<string, number>, undoId: await ready() }
}

/**
 * "Tamamlandı Olarak İşle" — eğitmenin kendi yetkisiyle seçilen çalışmaları
 * tamamlanmış kabul etmesi. Öğrenci sisteme eklenmeden önce bitirdiği,
 * göndermeyi unuttuğu veya süresi geçtikten sonra tamamladığı işler için.
 */
export async function completeUnitsManuallyAction(
  studentId: string,
  bookId: string,
  input: BulkInput
) {
  return callBulkRpc('complete_units_manually', studentId, bookId, input)
}

/**
 * "Onayla" — yalnız Onay Bekliyor durumundaki öğrenci gönderimlerinin
 * normal öğretmen onayı. Uygun olmayan öğeler sessizce atlanır.
 */
export async function approveUnitsAction(studentId: string, bookId: string, input: BulkInput) {
  return callBulkRpc('approve_units_bulk', studentId, bookId, input)
}

/**
 * "Tamamlanmayı Geri Al" — yanlış veya artık geçerli olmayan completion
 * kaydını kontrollü biçimde geri alır. Hard delete yapılmaz; kayıt
 * 'reverted' işaretlenir ve geçmiş izi korunur.
 */
export async function revertUnitsAction(studentId: string, bookId: string, input: BulkInput, undoId?: string) {
  return callBulkRpc('revert_units_completion', studentId, bookId, input, undoId)
}

/** Kitap atanmadan önce yapılmış: bitmiş sayılır, haftalık çalışmaya ve tempoya
 *  girmez. Birim ödevdeyse ödevden düşer (205). */
export async function markDoneBeforeAction(studentId: string, bookId: string, input: BulkInput, undoId?: string) {
  return callBulkRpc('mark_units_done_before', studentId, bookId, input, undoId)
}
