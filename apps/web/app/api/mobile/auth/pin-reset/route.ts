import { z } from 'zod'
import { pinResetRequest } from '@/lib/auth/login-core'
import { ephemeralClient, errorJson, json, parseBody, rejectBrowser } from '@/lib/mobile-api'

// "PIN'imi unuttum" (143). Web ile aynı: yanıt her durumda aynı, kullanıcı
// adının varlığı belli edilmez; hız sınırlı.

export const dynamic = 'force-dynamic'

const Body = z.object({ username: z.string().max(64) })

export async function POST(request: Request) {
  const blocked = rejectBrowser(request)
  if (blocked) return blocked
  const body = await parseBody(request, Body)
  if ('response' in body) return body.response

  const result = await pinResetRequest(ephemeralClient(), body.data.username)
  if (!result.ok) return errorJson(result.error, 400)
  return json({ ok: true })
}
