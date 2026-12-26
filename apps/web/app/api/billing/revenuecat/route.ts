import { NextResponse } from 'next/server'
import { syncEvent, verifyWebhook } from '@/lib/billing/revenuecat'

// REVENUECAT BİLDİRİMİ. İmza HAM gövdeden doğrulanır. 200 dışındaki yanıtta
// RevenueCat yeniden dener; o yüzden yazma hatası 500 döner, yutulmaz.

export const dynamic = 'force-dynamic'

const reply = (status: number) => new NextResponse(null, { status })

export async function POST(request: Request) {
  const secret = process.env.REVENUECAT_WEBHOOK_SECRET
  const key = process.env.REVENUECAT_SECRET_KEY
  if (!secret || !key) return reply(404)

  const raw = await request.text()
  if (!verifyWebhook(raw, request.headers.get('x-revenuecat-webhook-signature'), secret)) return reply(401)

  let payload: unknown
  try {
    payload = JSON.parse(raw)
  } catch {
    return reply(400)
  }
  const errors = await syncEvent(payload, key)
  for (const e of errors) console.error('[billing] mağaza bildirimi işlenemedi:', e)
  return reply(errors.length ? 500 : 200)
}
