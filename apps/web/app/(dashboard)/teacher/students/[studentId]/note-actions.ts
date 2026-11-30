'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getTeacherContext } from '@/lib/workspace'
import * as notes from '@iz/shared/services/teacher-notes'

// Akademik notlar — mantık @iz/shared/services/teacher-notes'ta; mobil aynı
// servisi kullanır.

function done(studentId: string, r: notes.NoteResult) {
  if (r.success) revalidatePath(`/teacher/students/${studentId}`)
  return r
}

export async function addAcademicNoteAction(studentId: string, noteText: string, pinned = false) {
  await getTeacherContext()
  return done(studentId, await notes.addAcademicNote(await createClient(), studentId, noteText, pinned))
}

export async function setAcademicNotePinnedAction(studentId: string, noteId: string, pinned: boolean) {
  await getTeacherContext()
  return done(studentId, await notes.setAcademicNotePinned(await createClient(), noteId, pinned))
}

export async function deleteAcademicNoteAction(studentId: string, noteId: string) {
  await getTeacherContext()
  return done(studentId, await notes.deleteAcademicNote(await createClient(), noteId))
}
