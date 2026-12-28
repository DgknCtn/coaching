'use server'

import { revalidatePath } from 'next/cache'
import { logAudit } from '@/lib/audit'
import { dbErrorToTr } from '@/lib/auth-errors'
import { createClient } from '@/lib/supabase/server'
import { uuidSchema } from '@/lib/validation'
import { getTeacherContext } from '@/lib/workspace'

/** Yalnız verilen işlemin değiştirdiği satırları eski haline getirir. Kim,
 *  ne zaman ve "arada değişti mi" denetimi undo_action'da (206). */
export async function undoLastAction(studentId: string, undoId: string): Promise<{ error?: string }> {
  if (!uuidSchema.safeParse(studentId).success || !uuidSchema.safeParse(undoId).success) return { error: 'Geçersiz işlem.' }
  const { workspaceId } = await getTeacherContext()
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('undo_action', { p_undo_id: undoId })
  if (error) return { error: dbErrorToTr(error.message) }

  await logAudit(supabase, { workspaceId, action: 'action.undo', entityType: 'student', entityId: studentId, detail: { undoId, result: data ?? null } })
  revalidatePath(`/teacher/students/${studentId}`, 'layout')
  revalidatePath('/teacher')
  revalidatePath('/teacher/tasks')
  revalidatePath('/student')
  revalidatePath('/student/haftam')
  return {}
}
