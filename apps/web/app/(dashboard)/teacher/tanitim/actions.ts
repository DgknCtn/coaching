'use server'

import { revalidatePath } from 'next/cache'
import { dbErrorToTr } from '@iz/shared/errors'
import { createClient } from '@/lib/supabase/server'
import { getTeacherContext } from '@/lib/workspace'
import { saveCoachPage, type CoachPageInput, type LeadStatus } from '@/lib/coach-page'

type Result = { error?: string; success?: boolean }

export async function saveCoachPageAction(input: CoachPageInput): Promise<Result & { slug?: string }> {
  const c = await getTeacherContext()
  const r = await saveCoachPage(await createClient(), { workspaceId: c.workspaceId, profileId: c.profile.id as string }, input)
  if ('success' in r) revalidatePath('/teacher/tanitim')
  return r
}

// Satır güvenliği (203): koç yalnız kendi sayfasına gelen isteğe dokunur.
export async function setLeadStatusAction(id: string, status: LeadStatus): Promise<Result> {
  await getTeacherContext()
  const { error } = await (await createClient()).from('coach_leads').update({ status }).eq('id', id)
  if (error) return { error: dbErrorToTr(error.message) }
  revalidatePath('/teacher', 'layout')
  return { success: true }
}

export async function deleteLeadAction(id: string): Promise<Result> {
  await getTeacherContext()
  const { error } = await (await createClient()).from('coach_leads').delete().eq('id', id)
  if (error) return { error: dbErrorToTr(error.message) }
  revalidatePath('/teacher', 'layout')
  return { success: true }
}
