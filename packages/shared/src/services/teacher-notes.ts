import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { firstIssue, uuidSchema } from '../validation'
import { dbErrorToTr } from '../errors'

// ÖĞRETMENİN AKADEMİK NOTLARI — web ve mobil için TEK uygulama. Notlar
// veliye gösterilmez (RLS). Yetki RPC'lerde.

export type NoteResult = { success: true; error?: undefined } | { error: string; success?: undefined }

const addSchema = z.object({
  studentId: uuidSchema,
  noteText: z.string().trim().min(1, 'Not boş olamaz.').max(2000, 'Not en fazla 2000 karakter olabilir.'),
  pinned: z.boolean().default(false),
})

export async function addAcademicNote(db: SupabaseClient, studentId: string, noteText: string, pinned = false): Promise<NoteResult> {
  const parsed = addSchema.safeParse({ studentId, noteText, pinned })
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db.rpc('add_academic_note', {
    p_student_id: parsed.data.studentId,
    p_note_text: parsed.data.noteText,
    p_pinned: parsed.data.pinned,
  })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}

export async function setAcademicNotePinned(db: SupabaseClient, noteId: string, pinned: boolean): Promise<NoteResult> {
  const parsed = uuidSchema.safeParse(noteId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db.rpc('set_academic_note_pinned', { p_note_id: parsed.data, p_pinned: pinned })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}

export async function deleteAcademicNote(db: SupabaseClient, noteId: string): Promise<NoteResult> {
  const parsed = uuidSchema.safeParse(noteId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db.rpc('delete_academic_note', { p_note_id: parsed.data })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}
