import type { SupabaseClient } from '@supabase/supabase-js'
import { checkInSchema, firstIssue, uuidSchema } from '../validation'
import { dbErrorToTr } from '../errors'
import { todayDateString } from '../homework-status'

// ÖĞRENCİ ÖDEV İŞLEMLERİ — web ve mobil için TEK uygulama
// (docs/mobile-plan.md §3.2). İstemciyi çağıran verir: web sunucu
// eyleminden çerezli istemciyle, mobil cihazda kullanıcının kendi
// belirteciyle. Yetki RLS ve definer RPC'lerdedir; burada sır yok.

// Web istemcileri `res.error` alanına doğrudan bakar; iki kol da iki alanı taşır.
export type ServiceResult = { success: true; error?: undefined } | { error: string; success?: undefined }

// R5.1: çalışmanın GERÇEKTEN yapıldığı gün. Öğrenci geçmiş bir gün
// seçebilir ("dün çalıştım, bugün işaretliyorum"); gelecek gün seçemez.
// Verilmezse RPC bugünü kullanır.
export function normalizeStudiedOn(value?: string): string | null {
  if (!value) return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  return value > todayDateString() ? null : value
}

export async function submitHomeworkItem(
  db: SupabaseClient,
  homeworkItemId: string,
  studiedOn?: string
): Promise<ServiceResult> {
  const parsed = uuidSchema.safeParse(homeworkItemId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db.rpc('submit_homework_item_for_approval', {
    p_homework_item_id: homeworkItemId,
    p_studied_on: normalizeStudiedOn(studiedOn),
  })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}

// Toplu gönderim (R3 v2 §D): arka planda kalemler yine tek tek güncellenir.
export async function submitHomeworkBatch(
  db: SupabaseClient,
  homeworkBatchId: string,
  bookId?: string,
  studiedOn?: string
): Promise<ServiceResult> {
  const parsedBatch = uuidSchema.safeParse(homeworkBatchId)
  if (!parsedBatch.success) return { error: firstIssue(parsedBatch.error) }
  let parsedBookId: string | null = null
  if (bookId) {
    const parsedBook = uuidSchema.safeParse(bookId)
    if (!parsedBook.success) return { error: firstIssue(parsedBook.error) }
    parsedBookId = parsedBook.data
  }
  const { error } = await db.rpc('submit_homework_items_bulk', {
    p_homework_batch_id: parsedBatch.data,
    p_book_id: parsedBookId,
    p_studied_on: normalizeStudiedOn(studiedOn),
  })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}

export async function revertCompleted(db: SupabaseClient, homeworkItemId: string): Promise<ServiceResult> {
  const parsed = uuidSchema.safeParse(homeworkItemId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db.rpc('revert_homework_item_completion', { p_homework_item_id: homeworkItemId })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}

export async function submitCheckIn(
  db: SupabaseClient,
  checkInId: string,
  mood: string,
  message: string
): Promise<ServiceResult> {
  const parsed = checkInSchema.safeParse({ checkInId, mood, message })
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db.rpc('submit_student_check_in', {
    p_check_in_id: parsed.data.checkInId,
    p_mood: parsed.data.mood,
    p_message: parsed.data.message || null,
  })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}

// R4 §6: video görevini öğrenci kendi işaretler, öğretmen onayı gerekmez
// (video_watch_marks, 023).
export async function markVideoWatched(
  db: SupabaseClient,
  ctx: { workspaceId: string; studentId: string },
  assignmentId: string,
  sectionId: string | null
): Promise<ServiceResult> {
  const parsedAssignment = uuidSchema.safeParse(assignmentId)
  if (!parsedAssignment.success) return { error: firstIssue(parsedAssignment.error) }
  if (sectionId !== null) {
    const parsedSection = uuidSchema.safeParse(sectionId)
    if (!parsedSection.success) return { error: firstIssue(parsedSection.error) }
  }

  // Atama gerçekten bu öğrenciye mi ait? RLS (023) zaten yabancı bir
  // atamaya yazmayı reddediyor, ama tek savunma katmanı DB olmamalı.
  const { data: assignment } = await db
    .from('student_book_assignments')
    .select('id')
    .eq('id', parsedAssignment.data)
    .eq('student_id', ctx.studentId)
    .eq('workspace_id', ctx.workspaceId)
    .maybeSingle()
  if (!assignment) return { error: 'Bu kitap sana atanmamış.' }

  // Aynı kaynağı iki kez işaretlemek hata değildir; benzersiz indeks
  // (023) çakışmayı sessizce yutar.
  const { error } = await db
    .from('video_watch_marks')
    .upsert(
      { workspace_id: ctx.workspaceId, student_book_assignment_id: parsedAssignment.data, section_id: sectionId },
      { ignoreDuplicates: true }
    )
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}
