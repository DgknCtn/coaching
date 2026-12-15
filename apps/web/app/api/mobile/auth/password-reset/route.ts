import { z } from 'zod'
import { passwordResetRequest } from '@/lib/auth/login-core'
import { ephemeralClient, errorJson, json, parseBody, rejectBrowser } from '@/lib/mobile-api'

// "Şifremi unuttum" (öğretmen/admin, mobile-app-plan §4.3). Web ile aynı
// çekirdek: yanıt her durumda aynı, adresin kayıtlı olduğu belli edilmez;
// hız sınırlı.

export const dynamic = 'force-dynamic'

const Body = z.object({ email: z.string().max(320) })

export async function POST(request: Request) {
  const blocked = rejectBrowser(request)
  if (blocked) return blocked
  const body = await parseBody(request, Body)
  if ('response' in body) return body.response

  const result = await passwordResetRequest(ephemeralClient(), body.data.email)
  if (!result.ok) return errorJson(result.error, 400)
  return json({ ok: true })
}
