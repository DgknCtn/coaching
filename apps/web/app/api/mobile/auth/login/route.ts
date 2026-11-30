import { z } from 'zod'
import { unifiedLogin } from '@/lib/auth/login-core'
import { ephemeralClient, errorJson, json, parseBody, rejectBrowser } from '@/lib/mobile-api'

// MOBİL GİRİŞ (docs/mobile-plan.md §3.4). Web'in tek giriş ekranıyla aynı
// çekirdek: e-posta + şifre ya da kullanıcı adı + PIN; hız sınırı, kilit
// mesajları ve giriş kaydı aynı. Dönen oturum cihazın güvenli deposuna
// yazılır; sunucu hiçbir şey saklamaz.

export const dynamic = 'force-dynamic'

const Body = z.object({
  identifier: z.string().max(320),
  secret: z.string().max(200),
})

export async function POST(request: Request) {
  const blocked = rejectBrowser(request)
  if (blocked) return blocked
  const body = await parseBody(request, Body)
  if ('response' in body) return body.response

  const result = await unifiedLogin(ephemeralClient(), body.data.identifier, body.data.secret)
  if (!result.ok) return errorJson(result.error, 400)
  if (!result.session) return errorJson('Oturum açılamadı; tekrar deneyin.', 502)

  const { access_token, refresh_token, expires_at } = result.session
  return json({ session: { access_token, refresh_token, expires_at }, method: result.method })
}
