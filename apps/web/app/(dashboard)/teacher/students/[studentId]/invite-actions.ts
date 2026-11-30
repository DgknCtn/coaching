'use server'

import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { getTeacherContext } from '@/lib/workspace'
import * as core from '@/lib/invites-core'

// Davetler — mantık lib/invites-core.ts'te; mobil aynı çekirdeği kullanır.

async function ctx() {
  const c = await getTeacherContext()
  const h = await headers()
  const host = h.get('host') ?? 'localhost:3000'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  return {
    supabase: c.supabase,
    workspaceId: c.workspaceId,
    profile: { id: c.profile.id as string },
    revalidate: (p: string) => revalidatePath(p),
    appUrl: `${proto}://${host}`,
  }
}

export async function createInviteAction(studentId: string, role: 'student' | 'parent', email?: string) {
  return core.createInvite(await ctx(), studentId, role, email)
}

export async function revokeInviteAction(studentId: string, invitationId: string) {
  return core.revokeInvite(await ctx(), studentId, invitationId)
}
