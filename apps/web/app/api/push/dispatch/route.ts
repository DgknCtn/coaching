import { NextResponse } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { createServiceClient } from '@/lib/supabase/service'
import { dispatchPush } from '@/lib/push/dispatch'

// BİLDİRİM GÖNDERİMİ — yalnız veritabanı zamanlayıcısı çağırır (171:
// pg_cron + pg_net, sır Vault'ta). Sır eşleşmezse hiçbir şey okunmaz.

export const dynamic = 'force-dynamic'
export const maxDuration = 30

function authorized(request: Request): boolean {
  const secret = process.env.PUSH_DISPATCH_SECRET ?? ''
  const given = request.headers.get('authorization') ?? ''
  const expected = `Bearer ${secret}`
  if (secret.length < 32 || given.length !== expected.length) return false
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected))
}

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: 'Yetkisiz.' }, { status: 401 })
  try {
    const summary = await dispatchPush(createServiceClient(), { accessToken: process.env.EXPO_ACCESS_TOKEN || undefined })
    return NextResponse.json(summary)
  } catch (e) {
    console.error('[push] gönderim düştü:', e instanceof Error ? e.message : e)
    return NextResponse.json({ error: 'Gönderim yapılamadı.' }, { status: 500 })
  }
}
