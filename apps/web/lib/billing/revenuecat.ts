import 'server-only'

import { createHmac, timingSafeEqual } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { parseProductId } from '@iz/shared/license-packages'
import { createServiceClient } from '@/lib/supabase/service'

// MAĞAZA SATIN ALMASI (204). RevenueCat App Store ve Google Play'i tek yerde
// toplar; uygulamadaki kullanıcı kimliği ÇALIŞMA ALANININ kimliğidir.
//
// BİLDİRİME DEĞİL DURUMA GÜVENİLİR: bildirim yalnız "bak" der. Güncel durum
// her seferinde RevenueCat'ten okunup apply_store_subscription'a verilir.
// Bildirim iki kez gelse, sırası bozulsa, biri kaybolsa sonuç değişmez.
// Telefonun "satın aldım" demesi de yalnız aynı okumayı başlatır.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const TOLERANCE_SECONDS = 300

/** X-RevenueCat-Webhook-Signature: t=<sn>,v1=<hmac("t.gövde")>. */
export function verifyWebhook(rawBody: string, header: string | null, secret: string, now = new Date()): boolean {
  const m = /^t=(\d+),v1=([0-9a-f]{64})$/i.exec(header ?? '')
  if (!m) return false
  if (Math.abs(now.getTime() / 1000 - Number(m[1])) > TOLERANCE_SECONDS) return false
  const expected = createHmac('sha256', secret).update(`${m[1]}.${rawBody}`).digest()
  return timingSafeEqual(expected, Buffer.from(m[2], 'hex'))
}

/** Bildirimin ilgilendirdiği çalışma alanları (taşınmada iki taraf da). */
export function eventWorkspaces(payload: unknown): string[] {
  const e = (payload as { event?: Record<string, unknown> } | null)?.event
  if (!e) return []
  const ids = [e.app_user_id, ...((e.transferred_from as unknown[]) ?? []), ...((e.transferred_to as unknown[]) ?? [])]
  return [...new Set(ids.filter((x): x is string => typeof x === 'string' && UUID.test(x)))]
}

interface RawSubscription {
  store: string
  purchase_date: string
  expires_date: string | null
  grace_period_expires_date: string | null
  unsubscribe_detected_at: string | null
  refunded_at: string | null
  is_sandbox: boolean
  store_transaction_id?: string | number | null
  ownership_type?: string
}

export interface StoreSubscription {
  store: 'app_store' | 'play_store'
  productId: string
  studentLimit: number
  months: 1 | 12
  startsAt: string
  expiresAt: string
  willRenew: boolean
  isSandbox: boolean
  reference: string | null
}

/** Süren aboneliklerden son alınan; süren yoksa en son biten. */
export function currentSubscription(subscriptions: Record<string, unknown>, now = new Date()): StoreSubscription | null {
  const list = Object.entries(subscriptions).flatMap(([id, value]): StoreSubscription[] => {
    const s = value as RawSubscription
    const product = parseProductId(id)
    if (!product || !s.expires_date || s.refunded_at) return []
    if (s.store !== 'app_store' && s.store !== 'play_store') return []
    if (s.ownership_type && s.ownership_type !== 'PURCHASED') return []
    const grace = s.grace_period_expires_date
    return [
      {
        store: s.store,
        productId: id,
        ...product,
        startsAt: s.purchase_date,
        expiresAt: grace && Date.parse(grace) > Date.parse(s.expires_date) ? grace : s.expires_date,
        willRenew: !s.unsubscribe_detected_at,
        isSandbox: s.is_sandbox === true,
        reference: s.store_transaction_id == null ? null : String(s.store_transaction_id),
      },
    ]
  })
  const active = list.filter(s => Date.parse(s.expiresAt) > now.getTime())
  if (active.length) return active.sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))[0]
  return list.sort((a, b) => Date.parse(b.expiresAt) - Date.parse(a.expiresAt))[0] ?? null
}

/** Alanın mağaza durumunu okur ve lisansa işler. Hata fırlatır: çağıran yeniden dener. */
export async function syncWorkspace(service: SupabaseClient, workspaceId: string, secretKey: string, http: typeof fetch = fetch): Promise<void> {
  const res = await http(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(workspaceId)}`, {
    headers: { Authorization: `Bearer ${secretKey}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`RevenueCat ${res.status} yanıtı verdi`)
  const body = (await res.json()) as { request_date: string; subscriber: { subscriptions?: Record<string, unknown> } }
  const s = currentSubscription(body.subscriber.subscriptions ?? {}, new Date(body.request_date))
  const { error } = await service.rpc('apply_store_subscription', {
    p_workspace_id: workspaceId,
    p_observed_at: body.request_date,
    ...(s && {
      p_store: s.store,
      p_product_id: s.productId,
      p_student_count: s.studentLimit,
      p_months: s.months,
      p_reference: s.reference,
      p_starts_at: s.startsAt,
      p_expires_at: s.expiresAt,
      p_will_renew: s.willRenew,
      p_is_sandbox: s.isSandbox,
    }),
  })
  if (error) throw new Error(`Mağaza durumu yazılamadı: ${error.message}`)
}

/** Uygulamanın satın alma ucu için: çağıran, alanın sahibi olduğunu ÖNCE doğrular. */
export const syncOwnedWorkspace = (workspaceId: string, secretKey: string) => syncWorkspace(createServiceClient(), workspaceId, secretKey)

/** Bildirimdeki alanları eşitler; silinmiş alan atlanır. Dönen: hata iletileri. */
export async function syncEvent(payload: unknown, secretKey: string): Promise<string[]> {
  const ids = eventWorkspaces(payload)
  if (ids.length === 0) return []
  const service = createServiceClient()
  const { data, error } = await service.from('workspaces').select('id').in('id', ids)
  if (error) return [error.message]
  const results = await Promise.allSettled(data.map(w => syncWorkspace(service, w.id as string, secretKey)))
  return results.flatMap(r => (r.status === 'rejected' ? [(r.reason as Error).message] : []))
}
