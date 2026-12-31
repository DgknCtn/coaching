'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getTeacherContext } from '@/lib/workspace'
import { saveExamDistribution, setExamDistributionActive, type ExamDistributionInput } from '@iz/shared/services/exam-distributions'

export async function saveDistributionAction(input: ExamDistributionInput) {
  const { workspaceId } = await getTeacherContext()
  const r = await saveExamDistribution(await createClient(), workspaceId, input)
  if (r.success) revalidatePath('/teacher/curriculum/dagilimlar')
  return r
}

export async function setDistributionActiveAction(id: string, active: boolean) {
  const { workspaceId } = await getTeacherContext()
  const r = await setExamDistributionActive(await createClient(), workspaceId, id, active)
  if (r.success) revalidatePath('/teacher/curriculum/dagilimlar')
  return r
}
