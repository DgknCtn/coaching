'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getTeacherContext } from '@/lib/workspace'
import { createClient } from '@/lib/supabase/server'
import * as svc from '@iz/shared/services/teacher-settings'

// Destek — mantık @iz/shared/services/teacher-settings'te.

export async function openTicketAction(subject: string, body: string, category: string): Promise<{ error?: string }> {
  const c = await getTeacherContext()
  const r = await svc.openTicket(await createClient(), { workspaceId: c.workspaceId, profileId: c.profile.id as string, role: c.role as string }, subject, body, category)
  if (r.error !== undefined) return { error: r.error }
  revalidatePath('/teacher/destek')
  redirect(`/teacher/destek/${r.ticketId}`)
}

export async function replyTicketAction(ticketId: string, body: string): Promise<{ error?: string }> {
  await getTeacherContext()
  const r = await svc.replyTicket(await createClient(), ticketId, body)
  if (r.error) return { error: r.error }
  revalidatePath(`/teacher/destek/${ticketId}`)
  return {}
}

export async function closeTicketAction(ticketId: string): Promise<{ error?: string }> {
  await getTeacherContext()
  const r = await svc.closeTicket(await createClient(), ticketId)
  if (r.error) return { error: r.error }
  revalidatePath(`/teacher/destek/${ticketId}`)
  revalidatePath('/teacher/destek')
  return {}
}
