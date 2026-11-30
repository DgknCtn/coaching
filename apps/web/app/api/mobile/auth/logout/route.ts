import { logAuthEvent } from '@/lib/auth-audit'
import { bearerClient, errorJson, json, rejectBrowser } from '@/lib/mobile-api'

// MOBİL ÇIKIŞ KAYDI. Oturumu cihaz kendisi kapatır (Supabase signOut, bu
// oturumun yenileme belirtecini iptal eder); bu uç yalnız 'logout' olayını
// yazar (O-04: giriş kaydı yalnız sunucudan). F6'da cihazın bildirim
// anahtarı da burada silinecek.

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const blocked = rejectBrowser(request)
  if (blocked) return blocked
  const auth = await bearerClient(request)
  if (!auth) return errorJson('Oturum geçersiz.', 401)

  const { data } = await auth.supabase
    .from('profiles')
    .select('id')
    .eq('auth_user_id', auth.user.id)
    .maybeSingle()
  await logAuthEvent({ type: 'logout', profileId: (data as { id: string } | null)?.id ?? null })
  return json({ ok: true })
}
