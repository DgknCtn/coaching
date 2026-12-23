'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getTeacherContext } from '@/lib/workspace'
import * as svc from '@iz/shared/services/teacher-settings'
import { saveOwnContact } from '@iz/shared/services/teacher-contact'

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

/** Veliye açılan WhatsApp numarası (201); boş numara kapatır. */
export async function saveParentContactAction(phone: string): Promise<{ error?: string; success?: boolean }> {
  const c = await ctx()
  const r = await saveOwnContact(c.db, c.ctx, phone)
  if (r.success) revalidatePath('/teacher/ayarlar')
  return r
}

export async function changePasswordAction(currentPassword: string, password: string, passwordConfirm: string): Promise<{ error?: string; success?: boolean }> {
  return svc.changePassword(await createClient(), currentPassword, password, passwordConfirm)
}

/**
 * Öğretmen paneline girerken iki aşamalı doğrulama kodu sorulsun mu (189).
 * skip=true (sorulmasın) yalnız kodla doğrulanmış oturumda kabul edilir;
 * kural RPC'de. Yönetim paneli her durumda kod ister.
 */
export async function setMfaPanelSkipAction(skip: boolean): Promise<{ error?: string; success?: boolean }> {
  await getTeacherContext()
  const supabase = await createClient()
  const { error } = await supabase.rpc('set_mfa_panel_skip' as never, { p_skip: skip } as never)
  if (error) {
    return { error: /doğrulama kodunu/.test(error.message) ? error.message : 'Ayar kaydedilemedi; tekrar deneyin.' }
  }
  revalidatePath('/teacher/ayarlar')
  revalidatePath('/teacher/ayarlar/guvenlik')
  return { success: true }
}

/**
 * Yönetim paneline girerken kod sorulsun mu (192). Yalnız yönetici
 * bayraklı hesap; kapatmak kodla doğrulanmış oturum ister. Kurallar RPC'de.
 */
export async function setMfaAdminSkipAction(skip: boolean): Promise<{ error?: string; success?: boolean }> {
  await getTeacherContext()
  const supabase = await createClient()
  const { error } = await supabase.rpc('set_mfa_admin_skip' as never, { p_skip: skip } as never)
  if (error) {
    return { error: /doğrulama kodunu/.test(error.message) ? error.message : 'Ayar kaydedilemedi; tekrar deneyin.' }
  }
  revalidatePath('/teacher/ayarlar')
  revalidatePath('/teacher/ayarlar/guvenlik')
  return { success: true }
}
