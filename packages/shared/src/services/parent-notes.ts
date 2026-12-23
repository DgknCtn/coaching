import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { dbErrorToTr } from '../errors'
import type { NoteResult } from './teacher-notes'

// ÖĞRETMENİN VELİYE AÇIK NOTU (200, K-U5). Akademik nottan ayrıdır; o
// öğretmene özel kalır. Yetki RLS'te: öğretmen yazar ve siler, veli okur.

export interface ParentNote {
  id: string
  note_text: string
  created_at: string
}

const schema = z.object({
  workspaceId: z.string().uuid(),
  studentId: z.string().uuid(),
  authorId: z.string().uuid(),
  text: z.string().trim().min(1, 'Not boş olamaz.').max(1000, 'Not en fazla 1000 karakter olabilir.'),
})

export async function listParentNotes(db: SupabaseClient, studentId: string, limit: number): Promise<ParentNote[]> {
  const { data, error } = await db.from('parent_notes').select('id, note_text, created_at').eq('student_id', studentId).order('created_at', { ascending: false }).limit(limit)
  if (error) throw error
  return (data ?? []) as ParentNote[]
}

export async function addParentNote(db: SupabaseClient, input: z.input<typeof schema>): Promise<NoteResult> {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0].message }
  const { workspaceId, studentId, authorId, text } = parsed.data
  const { error } = await db.from('parent_notes').insert({ workspace_id: workspaceId, student_id: studentId, author_profile_id: authorId, note_text: text })
  return error ? { error: dbErrorToTr(error.message) } : { success: true }
}

export async function deleteParentNote(db: SupabaseClient, id: string): Promise<NoteResult> {
  const { error } = await db.from('parent_notes').delete().eq('id', id)
  return error ? { error: dbErrorToTr(error.message) } : { success: true }
}
