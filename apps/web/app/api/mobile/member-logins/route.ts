import { z } from 'zod'
import * as logins from '@/lib/member-logins-core'
import * as invites from '@/lib/invites-core'
import { errorJson, json, parseBody, rejectBrowser, teacherFromBearer } from '@/lib/mobile-api'

// ÖĞRENCİ/VELİ GİRİŞ HESAPLARI VE DAVETLER — mobil (docs/mobile-plan.md §3.4).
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
  z.object({ op: z.literal('invite'), workspaceId: uuid, studentId: uuid, role: z.enum(['student', 'parent']), email: z.string().max(320).optional() }),
  z.object({ op: z.literal('revokeInvite'), workspaceId: uuid, studentId: uuid, invitationId: uuid }),
])

function appUrl(request: Request): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? new URL(request.url).origin
}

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
    case 'invite':
      return result(await invites.createInvite({ ...ctx, appUrl: appUrl(request) }, b.studentId, b.role, b.email))
    case 'revokeInvite':
      return result(await invites.revokeInvite(ctx, b.studentId, b.invitationId))
  }
}

function result(r: object) {
  return 'error' in r && typeof (r as { error?: unknown }).error === 'string' ? errorJson((r as { error: string }).error) : json(r)
}
