'use server'

import { revalidatePath } from 'next/cache'
import { getTeacherContext } from '@/lib/workspace'
import * as core from '@/lib/member-logins-core'

// Öğrenci ve veli giriş hesapları — mantık lib/member-logins-core.ts'te;
// mobil /api/mobile/member-logins aynı çekirdeği kullanır.
export type { MemberLoginRow } from '@/lib/member-logins-core'

async function ctx(): Promise<core.TeacherCtx> {
  const c = await getTeacherContext()
  return { supabase: c.supabase, workspaceId: c.workspaceId, profile: { id: c.profile.id as string }, revalidate: p => revalidatePath(p) }
}

export async function issueStudentLoginAction(studentId: string, consent = false) {
  return core.issueStudentLogin(await ctx(), studentId, consent)
}

export async function issueParentLoginAction(studentId: string, parentName: string, consent = false) {
  return core.issueParentLogin(await ctx(), studentId, parentName, consent)
}

export async function convertMemberLoginAction(studentId: string, profileId: string, consent = false) {
  return core.convertMemberLogin(await ctx(), studentId, profileId, consent)
}

export async function renewMemberLoginAction(studentId: string, profileId: string) {
  return core.renewMemberLogin(await ctx(), studentId, profileId)
}

export async function disableMemberLoginAction(studentId: string, profileId: string) {
  return core.disableMemberLogin(await ctx(), studentId, profileId)
}
