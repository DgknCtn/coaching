'use server'

import { revalidatePath } from 'next/cache'
import { getTeacherContext } from '@/lib/workspace'
import * as core from '@/lib/invites-core'

// Eski davetlerin iptali (yeni davet oluşturulmaz; tek giriş = kullanıcı adı + PIN).

async function ctx() {
  const c = await getTeacherContext()
  return {
    supabase: c.supabase,
    workspaceId: c.workspaceId,
    profile: { id: c.profile.id as string },
    revalidate: (p: string) => revalidatePath(p),
  }
}

export async function revokeInviteAction(studentId: string, invitationId: string) {
  return core.revokeInvite(await ctx(), studentId, invitationId)
}
