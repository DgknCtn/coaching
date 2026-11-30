'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getTeacherContext } from '@/lib/workspace'
import { markDayNoteSeen } from '@iz/shared/loaders/teacher-today'

/**
 * Bir gün notunu "görüldü" olarak işaretler (§17A). Liste temizleme, görev
 * tamamlama değil. Mantık @iz/shared/loaders/teacher-today'de; mobil aynısını
 * kullanır.
 */
export async function markDayNoteSeenAction(noteId: string) {
  await getTeacherContext()
  const r = await markDayNoteSeen(await createClient(), noteId)
  if (r.error) return { error: r.error }
  revalidatePath('/teacher')
  return { success: true }
}
