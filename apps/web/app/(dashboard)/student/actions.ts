'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getStudentContext } from '@/lib/workspace'
import { markVideoWatched, submitCheckIn, type ServiceResult } from '@iz/shared/services/student-homework'

// Mantık @iz/shared/services/student-homework'te; mobil aynı servisi
// kullanır. Burada yalnız oturum denetimi ve sayfa yenileme. Çalışma
// teslimi haftam/actions.ts'te: iki ekran da aynı eylemi çağırır.

async function done(result: ServiceResult) {
  if (result.success) revalidatePath('/student')
  return result
}

export async function submitCheckInAction(checkInId: string, mood: string, message: string) {
  await getStudentContext() // auth check
  return done(await submitCheckIn(await createClient(), checkInId, mood, message))
}

export async function markVideoWatchedAction(assignmentId: string, sectionId: string | null) {
  const { workspaceId, student } = await getStudentContext()
  return done(
    await markVideoWatched(await createClient(), { workspaceId, studentId: student.id }, assignmentId, sectionId)
  )
}
