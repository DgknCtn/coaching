import 'server-only'
// DAVETLER — yalnız ESKİ davetlerin iptali. TEK GİRİŞ SİSTEMİ: öğrenci ve
// veli hesabını öğretmen açar (kullanıcı adı + PIN, lib/member-logins-core).
// E-postalı davet bağlantısı oluşturma kaldırıldı; süresi dolmamış eski
// bağlantılar (en çok 7 gün) iptal edilebilsin diye bu dosya duruyor.

import { z } from 'zod'
import type { TeacherCtx } from '@/lib/member-logins-core'
import { dbErrorToTr } from '@/lib/auth-errors'
import { firstIssue, uuidSchema } from '@/lib/validation'
import { logAudit } from '@/lib/audit'

/**
 * Daveti iptal eder.
 *
 * 'revoked' statüsü 001'den beri CHECK içindeydi ve /invite/[token] sayfası
 * mesajını gösterecek şekilde yazılmıştı, ama bu değeri yazan hiçbir kod
 * yoktu — yanlış kişiye giden link süresi dolana kadar açık kalıyordu.
 *
 * Yalnız 'pending' davet iptal edilir: kabul edilmiş bir daveti iptal etmek
 * kurulmuş bağlantıyı koparmaz, o iş veli bağlantısını kaldırmaktır.
 */
export async function revokeInvite(ctx: TeacherCtx, studentId: string, invitationId: string) {
  const parsed = z
    .object({ studentId: uuidSchema, invitationId: uuidSchema })
    .safeParse({ studentId, invitationId })
  if (!parsed.success) return { error: firstIssue(parsed.error) }

  const { workspaceId, supabase } = ctx

  const { error } = await supabase
    .from('invitations')
    .update({ status: 'revoked' })
    .eq('id', parsed.data.invitationId)
    .eq('workspace_id', workspaceId)
    .eq('status', 'pending')

  if (error) return { error: dbErrorToTr(error.message) }

  await logAudit(supabase, {
    workspaceId,
    action: 'invite.revoke',
    entityType: 'invitation',
    entityId: parsed.data.invitationId,
  })

  ctx.revalidate?.(`/teacher/students/${studentId}`)
  return { success: true }
}
