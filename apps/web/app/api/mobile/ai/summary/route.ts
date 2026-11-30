import { z } from 'zod'
import { generateStudentSummary } from '@/lib/ai/summary-core'
import { errorJson, json, parseBody, rejectBrowser, teacherFromBearer } from '@/lib/mobile-api'

// YAPAY ZEKÂ ÖZETİ — mobil (docs/mobile-plan.md §3.4). Web eylemiyle aynı
// çekirdek: açık onay (167), kota (146), adsız veri. Gateway anahtarı
// sunucuda kalır; cihaza yalnız taslak metin döner.

export const dynamic = 'force-dynamic'

const uuid = z.string().uuid()
const Body = z.discriminatedUnion('op', [
  z.object({ op: z.literal('summary'), workspaceId: uuid, studentId: uuid, kind: z.enum(['coach', 'parent']) }),
  z.object({ op: z.literal('consent'), workspaceId: uuid }),
])

export async function POST(request: Request) {
  const blocked = rejectBrowser(request)
  if (blocked) return blocked
  const body = await parseBody(request, Body)
  if ('response' in body) return body.response
  const b = body.data

  const t = await teacherFromBearer(request, b.workspaceId)
  if (!t) return errorJson('Bu işlem için öğretmen yetkisi gerekiyor.', 403)

  if (b.op === 'consent') {
    const { error } = await t.supabase.rpc('accept_ai_disclosure')
    return error ? errorJson('Onay kaydedilemedi; tekrar deneyin.') : json({ ok: true })
  }
  const r = await generateStudentSummary(t.supabase, { workspaceId: b.workspaceId, authUserId: t.user.id }, b.studentId, b.kind)
  if ('error' in r) return json({ error: r.error, needsConsent: r.needsConsent ?? false }, 400)
  return json(r)
}
