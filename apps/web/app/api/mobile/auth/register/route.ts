import { z } from 'zod'
import { registerTeacher } from '@/lib/auth/register-core'
import { ephemeralClient, errorJson, json, parseBody, rejectBrowser } from '@/lib/mobile-api'
import { mobileSignupOpen } from '@/lib/mobile-config'

// MOBİL ÖĞRETMEN KAYDI (docs/mobil-ux-plan.md §5.3). Uygulama içi satın alma
// (U6) hazır olana kadar kapalı: MOBILE_SIGNUP=1 verilmedikçe 404.

export const dynamic = 'force-dynamic'

const Body = z.object({ fullName: z.string().max(200), email: z.string().max(320), password: z.string().max(200) })

export async function POST(request: Request) {
  if (!mobileSignupOpen()) return errorJson('Bulunamadı.', 404)
  const blocked = rejectBrowser(request)
  if (blocked) return blocked
  const body = await parseBody(request, Body)
  if ('response' in body) return body.response

  const result = await registerTeacher(ephemeralClient(), body.data, { partnerCode: null })
  if (!result.ok) return errorJson(result.error, 400)
  if ('needsVerification' in result) return json({ needsVerification: true })
  const { access_token, refresh_token, expires_at } = result.session
  return json({ session: { access_token, refresh_token, expires_at } })
}
