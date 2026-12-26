import { z } from 'zod'
import { syncOwnedWorkspace } from '@/lib/billing/revenuecat'
import { loadPurchaseState } from '@/lib/billing/packages'
import { bearerClient, errorJson, json, parseBody, rejectBrowser } from '@/lib/mobile-api'

// UYGULAMADAN SATIN ALMA SONRASI: "aldım" bilgisine güvenilmez, RevenueCat'teki
// durum okunur. Bildirim gecikse de plan hemen açılır.

export const dynamic = 'force-dynamic'

const Body = z.object({ workspaceId: z.uuid() })

export async function POST(request: Request) {
  const key = process.env.REVENUECAT_SECRET_KEY
  if (!key) return errorJson('Bulunamadı.', 404)
  const blocked = rejectBrowser(request)
  if (blocked) return blocked
  const body = await parseBody(request, Body)
  if ('response' in body) return body.response
  const auth = await bearerClient(request)
  if (!auth) return errorJson('Oturum gerekli.', 401)

  // Yalnız sahibe dolu döner; süresi bitmiş alanda da çalışır.
  const { workspaceId } = body.data
  if (!(await loadPurchaseState(auth.supabase, workspaceId))) return errorJson('Bu işlemi yalnız çalışma alanı sahibi yapabilir.', 403)
  try {
    await syncOwnedWorkspace(workspaceId, key)
  } catch (e) {
    console.error('[billing] satın alma eşitlenemedi:', (e as Error).message)
    return errorJson('Satın almanız henüz doğrulanamadı. Birkaç dakika içinde kendiliğinden açılır.', 502)
  }
  return json({ state: await loadPurchaseState(auth.supabase, workspaceId) })
}
