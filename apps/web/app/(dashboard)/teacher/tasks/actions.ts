'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getTeacherContext } from '@/lib/workspace'
import * as approvals from '@iz/shared/services/teacher-approvals'

// Onaylar — mantık @iz/shared/services/teacher-approvals'ta; mobil aynı
// servisi kullanır.

function done<T extends approvals.ApprovalResult>(r: T): T {
  if (r.success) {
    revalidatePath('/teacher/tasks')
    revalidatePath('/teacher')
  }
  return r
}

export async function approveFromTasksAction(homeworkItemId: string) {
  const { workspaceId } = await getTeacherContext()
  return done(await approvals.approveItem(await createClient(), workspaceId, homeworkItemId))
}

export async function rejectFromTasksAction(homeworkItemId: string, note?: string) {
  const { workspaceId } = await getTeacherContext()
  return done(await approvals.rejectItem(await createClient(), workspaceId, homeworkItemId, note))
}

export async function approveHomeworkBatchAction(homeworkBatchId: string, bookId?: string) {
  await getTeacherContext()
  return done(await approvals.approveBatch(await createClient(), homeworkBatchId, bookId))
}

export async function approveSelectedItemsAction(homeworkItemIds: string[], studiedOn?: string) {
  await getTeacherContext()
  return done(await approvals.approveSelected(await createClient(), homeworkItemIds, studiedOn))
}
