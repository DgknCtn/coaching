'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getStudentContext } from '@/lib/workspace'
import {
  markVideoWatched,
  revertCompleted,
  submitCheckIn,
  submitHomeworkBatch,
  submitHomeworkItem,
  type ServiceResult,
} from '@iz/shared/services/student-homework'

// Mantık @iz/shared/services/student-homework'te; mobil aynı servisi
// kullanır. Burada yalnız oturum denetimi ve sayfa yenileme.

async function done(result: ServiceResult) {
  if (result.success) revalidatePath('/student')
  return result
}

export async function submitHomeworkItemAction(homeworkItemId: string, studiedOn?: string) {
  await getStudentContext() // auth check
  return done(await submitHomeworkItem(await createClient(), homeworkItemId, studiedOn))
}

export async function submitHomeworkBatchAction(homeworkBatchId: string, bookId?: string, studiedOn?: string) {
  await getStudentContext()
  return done(await submitHomeworkBatch(await createClient(), homeworkBatchId, bookId, studiedOn))
}

export async function revertCompletedAction(homeworkItemId: string) {
  await getStudentContext()
  return done(await revertCompleted(await createClient(), homeworkItemId))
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
