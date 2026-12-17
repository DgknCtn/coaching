import { z } from 'zod'
import * as logins from '@/lib/member-logins-core'
import * as invites from '@/lib/invites-core'
import { errorJson, json, parseBody, rejectBrowser, teacherFromBearer } from '@/lib/mobile-api'

// ÖĞRENCİ/VELİ GİRİŞ HESAPLARI — mobil (docs/mobile-plan.md §3.4). TEK GİRİŞ:
// hesabı öğretmen açar (kullanıcı adı + PIN); yeni e-posta daveti yok,
// yalnız süresi dolmamış eski davetin iptali (revokeInvite) kaldı.
// Web eylemleriyle aynı çekirdek (lib/member-logins-core, lib/invites-core).
// PIN sırrı ve servis istemcisi sunucuda kalır; cihaza yalnız sonuç döner
// (üretilen kullanıcı adı + PIN, öğretmenin öğrenciye iletmesi için).

export const dynamic = 'force-dynamic'

const uuid = z.string().uuid()
const Body = z.discriminatedUnion('op', [
  z.object({ op: z.literal('list'), workspaceId: uuid, studentId: uuid }),
  z.object({ op: z.literal('issueStudent'), workspaceId: uuid, studentId: uuid, consent: z.boolean().optional() }),
  z.object({ op: z.literal('issueParent'), workspaceId: uuid, studentId: uuid, parentName: z.string().max(120), consent: z.boolean().optional() }),
  z.object({ op: z.literal('convert'), workspaceId: uuid, studentId: uuid, profileId: uuid, consent: z.boolean().optional() }),
  z.object({ op: z.literal('renew'), workspaceId: uuid, studentId: uuid, profileId: uuid }),
  z.object({ op: z.literal('disable'), workspaceId: uuid, studentId: uuid, profileId: uuid }),
  z.object({ op: z.literal('revokeInvite'), workspaceId: uuid, studentId: uuid, invitationId: uuid }),
])

export async function POST(request: Request) {
  const blocked = rejectBrowser(request)
  if (blocked) return blocked
  const body = await parseBody(request, Body)
  if ('response' in body) return body.response
  const b = body.data

  const t = await teacherFromBearer(request, b.workspaceId)
  if (!t) return errorJson('Bu işlem için öğretmen yetkisi gerekiyor.', 403)
  const ctx: logins.TeacherCtx = { supabase: t.supabase, workspaceId: b.workspaceId, profile: { id: t.profileId } }

  switch (b.op) {
    case 'list': {
      const r = await logins.memberLogins(t.supabase, b.studentId)
      return 'error' in r ? errorJson(r.error) : json({ rows: r.rows })
    }
    case 'issueStudent':
      return result(await logins.issueStudentLogin(ctx, b.studentId, b.consent ?? false))
    case 'issueParent':
      return result(await logins.issueParentLogin(ctx, b.studentId, b.parentName, b.consent ?? false))
    case 'convert':
      return result(await logins.convertMemberLogin(ctx, b.studentId, b.profileId, b.consent ?? false))
    case 'renew':
      return result(await logins.renewMemberLogin(ctx, b.studentId, b.profileId))
    case 'disable':
      return result(await logins.disableMemberLogin(ctx, b.studentId, b.profileId))
    case 'revokeInvite':
      return result(await invites.revokeInvite(ctx, b.studentId, b.invitationId))
  }
}

function result(r: object) {
  return 'error' in r && typeof (r as { error?: unknown }).error === 'string' ? errorJson((r as { error: string }).error) : json(r)
}
