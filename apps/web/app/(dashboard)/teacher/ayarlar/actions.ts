'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getTeacherContext } from '@/lib/workspace'
import * as svc from '@iz/shared/services/teacher-settings'

// Hesap ayarları — mantık @iz/shared/services/teacher-settings'te; mobil
// aynı servisi kullanır.

async function ctx() {
  const c = await getTeacherContext()
  return { db: await createClient(), ctx: { workspaceId: c.workspaceId, profileId: c.profile.id as string, role: c.role as string } }
}

export async function updateAccountAction(fullName: string, workspaceName: string): Promise<{ error?: string; success?: boolean }> {
  const c = await ctx()
  const r = await svc.updateAccount(c.db, c.ctx, fullName, workspaceName)
  if (r.success) revalidatePath('/', 'layout')
  return r
}

export async function updateEmailNotificationsAction(enabled: boolean): Promise<{ error?: string; success?: boolean }> {
  const c = await ctx()
  const r = await svc.updateEmailNotifications(c.db, c.ctx, enabled)
  if (r.success) revalidatePath('/teacher/ayarlar')
  return r
}

export async function changePasswordAction(currentPassword: string, password: string, passwordConfirm: string): Promise<{ error?: string; success?: boolean }> {
  return svc.changePassword(await createClient(), currentPassword, password, passwordConfirm)
}
