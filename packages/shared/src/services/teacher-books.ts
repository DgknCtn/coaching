import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { assignBookSchema, firstIssue, uuidSchema } from '../validation'
import { dbErrorToTr } from '../errors'

// KİTAP ATAMA VE MÜFREDAT — web ve mobil için ortak (docs/mobile-plan.md
// §3.2). Kitap yapısı ve şablon düzenleme web'de kalır.

type Ok<T = object> = ({ success: true; error?: undefined } & T) | { error: string; success?: undefined }

export type AssignResult = {
  error?: string
  success?: boolean
  assignmentId?: string
  status?: 'active' | 'pending'
}

/**
 * Kitabı öğrenciye atar. RPC (098) atamayı 'pending' açar; Aktif istenirse
 * set_student_book_plan (036) ile hemen Aktif'e alınır.
 */
export async function assignBook(
  db: SupabaseClient,
  ctx: { workspaceId: string; activeTermId?: string | null },
  input: { studentId: string; bookId: string; scopeId: string | null; status?: 'active' | 'pending' }
): Promise<AssignResult> {
  const parsed = assignBookSchema.safeParse({ ...input, status: input.status ?? 'active' })
  if (!parsed.success) return { error: firstIssue(parsed.error) }

  let termId = ctx.activeTermId
  if (termId === undefined) {
    const { data } = await db.from('academic_terms').select('id').eq('workspace_id', ctx.workspaceId).eq('status', 'active').maybeSingle()
    termId = (data?.id as string | undefined) ?? null
  }
  if (!termId) return { error: 'Aktif dönem bulunamadı' }

  const { data, error } = await db.rpc('assign_book_to_student', {
    p_workspace_id: ctx.workspaceId,
    p_student_id: input.studentId,
    p_book_id: input.bookId,
    p_academic_term_id: termId,
    // Tarihler Kaynak Planı'nda belirlenir (R7 §4.2); atama anında boştur.
    p_start_date: null,
    p_target_end_date: null,
    p_scope_id: parsed.data.scopeId ?? null,
  })
  if (error) return { error: dbErrorToTr(error.message) }
  const assignmentId = (data as { student_book_assignment_id?: string } | null)?.student_book_assignment_id

  if (parsed.data.status === 'active' && assignmentId) {
    const { error: activateError } = await db.rpc('set_student_book_plan', {
      p_assignment_id: assignmentId,
      p_status: 'active',
      p_role: null,
      p_clear_role: false,
    })
    if (activateError) {
      return { error: "Kitap atandı ama Aktif yapılamadı; Kaynak Planı'ndan Aktif'e alın.", assignmentId, status: 'pending' }
    }
    return { success: true, assignmentId, status: 'active' }
  }
  return { success: true, assignmentId, status: 'pending' }
}

const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Geçerli bir tarih girin.')

/**
 * Şablondan akış kurar (snapshot). `replace` yalnız GEÇİLMEMİŞ satırları
 * tazeler; Geçildi işaretli konular korunur (§4.4).
 */
export async function assignCurriculumTemplate(
  db: SupabaseClient,
  input: { studentId: string; templateId: string; startDate: string; replace?: boolean }
): Promise<Ok> {
  const parsed = z.object({ studentId: uuidSchema, templateId: uuidSchema, startDate: isoDate }).safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db.rpc('assign_curriculum_template', {
    p_student_id: parsed.data.studentId,
    p_template_id: parsed.data.templateId,
    p_start_date: parsed.data.startDate,
    p_replace: input.replace ?? false,
  })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}

/** Geçildi işareti; planlanan bitişin geçmesi bunu ASLA yapmaz (MA-08). */
export async function setCurriculumItemPassed(db: SupabaseClient, itemId: string, passed: boolean): Promise<Ok> {
  const parsed = uuidSchema.safeParse(itemId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db.rpc('set_curriculum_item_passed', { p_item_id: parsed.data, p_passed: passed })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}
