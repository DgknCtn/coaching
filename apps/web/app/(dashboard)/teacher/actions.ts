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

/**
 * 30 günden eski gecikmeleri toplu serbest bırakır (İnceleme raporu B3,
 * migration 179 · close_stale_overdue). Kalemler silinmez.
 */
export async function closeStaleOverdueAction(): Promise<{ error?: string; released?: number }> {
  const { workspaceId } = await getTeacherContext()
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('close_stale_overdue', { p_workspace_id: workspaceId })
  if (error) return { error: 'Eski gecikmeler kapatılamadı; tekrar deneyin.' }
  revalidatePath('/teacher')
  revalidatePath('/teacher/tasks')
  return { released: Number((data as { released?: number } | null)?.released ?? 0) }
}
