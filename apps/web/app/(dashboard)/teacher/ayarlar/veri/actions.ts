'use server'

import { revalidatePath } from 'next/cache'
import { getTeacherContext } from '@/lib/workspace'
import * as svc from '@iz/shared/services/teacher-settings'

// Veri silme talebi (30 gün) — mantık @iz/shared/services/teacher-settings'te;
// mobil uygulama içi hesap silme (Apple 5.1.1(v)) aynı servisi kullanır.

export async function requestWorkspaceDeletionAction(reason: string): Promise<{ error?: string; requestId?: string }> {
  const { supabase, workspaceId, profile, role } = await getTeacherContext()
  const r = await svc.requestWorkspaceDeletion(supabase, { workspaceId, profileId: profile.id as string, role: role as string }, reason)
  if (r.error !== undefined) return { error: r.error }
  revalidatePath('/teacher/ayarlar/veri')
  return { requestId: r.requestId }
}

export async function cancelDeletionAction(requestId: string): Promise<{ error?: string }> {
  const { supabase } = await getTeacherContext()
  const r = await svc.cancelDeletion(supabase, requestId)
  if (r.error) return { error: r.error }
  revalidatePath('/teacher/ayarlar/veri')
  return {}
}
