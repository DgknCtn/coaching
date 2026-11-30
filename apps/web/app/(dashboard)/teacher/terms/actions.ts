'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getTeacherContext } from '@/lib/workspace'
import * as svc from '@iz/shared/services/teacher-settings'

// Dönemler — mantık @iz/shared/services/teacher-settings'te.

async function ctx() {
  const c = await getTeacherContext()
  return { db: await createClient(), ctx: { workspaceId: c.workspaceId, profileId: c.profile.id as string, role: c.role as string } }
}

function done<T extends { success?: boolean }>(r: T, dashboard = true): T {
  if (r.success) {
    revalidatePath('/teacher/terms')
    if (dashboard) revalidatePath('/teacher')
  }
  return r
}

export async function createTermAction(name: string, startDate?: string, endDate?: string) {
  const c = await ctx()
  return done(await svc.createTerm(c.db, c.ctx, name, startDate, endDate), false)
}

export async function updateTermAction(termId: string, name: string, startDate?: string, endDate?: string) {
  const c = await ctx()
  return done(await svc.updateTerm(c.db, c.ctx, termId, name, startDate, endDate))
}

export async function setTermActiveAction(termId: string) {
  const c = await ctx()
  return done(await svc.setTermActive(c.db, c.ctx, termId))
}

export async function archiveTermAction(termId: string) {
  const c = await ctx()
  return done(await svc.archiveTerm(c.db, c.ctx, termId), false)
}
