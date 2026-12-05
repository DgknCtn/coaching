import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { CheckoutFormResult } from '@/lib/billing/iyzico'
import { reconcileTokenedOrders, RECONCILE_BATCH } from '@/lib/billing/reconcile'
import { readRepo } from './helpers/repo'

// P0-3: ödeme sayfasına ulaşmış ama callback'i gelmemiş siparişler
// sağlayıcıya sorulur ve callback'le AYNI kurallardan geçer.

const NOW = new Date('2026-12-05T12:00:00Z')
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString()

function fakeDb(rows: { id: string; gross_kurus: number; provider_token: string; created_at: string }[]) {
  const calls: [string, ...unknown[]][] = []
  const rpc: [string, Record<string, unknown>][] = []
  const q: Record<string, (...a: unknown[]) => unknown> = {}
  for (const m of ['select', 'eq', 'not', 'lt', 'order']) q[m] = (...a: unknown[]) => (calls.push([m, ...a]), q)
  q.limit = (...a: unknown[]) => (calls.push(['limit', ...a]), Promise.resolve({ data: rows, error: null }))
  const db = {
    from: vi.fn(() => q),
    rpc: vi.fn((name: string, args: Record<string, unknown>) => (rpc.push([name, args]), Promise.resolve({ error: null }))),
  } as unknown as SupabaseClient
  return { db, calls, rpc }
}

const ok: CheckoutFormResult = { status: 'success', paymentStatus: 'SUCCESS', paidPrice: '499.00', paymentId: 'p1' }
const deps = (result: CheckoutFormResult | Error, verified = true) => ({
  retrieve: vi.fn(async () => {
    if (result instanceof Error) throw result
    return result
  }),
  verify: () => verified,
  isSuccessful: (r: CheckoutFormResult) => r.status === 'success' && r.paymentStatus === 'SUCCESS',
})

describe('belirteçli sipariş mutabakatı', () => {
  it('yalnız pending + belirteçli + 1 saatten eski siparişler, sınırlı sayıda sorulur', async () => {
    const { db, calls } = fakeDb([])
    await reconcileTokenedOrders(db, deps(ok), NOW)
    expect(calls).toContainEqual(['eq', 'status', 'pending'])
    expect(calls).toContainEqual(['not', 'provider_token', 'is', null])
    expect(calls).toContainEqual(['lt', 'created_at', hoursAgo(1)])
    expect(calls).toContainEqual(['limit', RECONCILE_BATCH])
  })

  it('imzalı başarılı ve tutarı tutan ödeme kaydedilir', async () => {
    const { db, rpc } = fakeDb([{ id: 'o1', gross_kurus: 49900, provider_token: 't1', created_at: hoursAgo(2) }])
    expect(await reconcileTokenedOrders(db, deps(ok), NOW)).toMatchObject({ checked: 1, paid: 1 })
    expect(rpc).toEqual([['settle_billing_order', expect.objectContaining({ p_order_id: 'o1', p_provider_payment_id: 'p1' })]])
  })

  it('tutar uyuşmazsa kaydedilmez, başarısız olur', async () => {
    const { db, rpc } = fakeDb([{ id: 'o1', gross_kurus: 99900, provider_token: 't1', created_at: hoursAgo(2) }])
    expect(await reconcileTokenedOrders(db, deps(ok), NOW)).toMatchObject({ failed: 1, paid: 0 })
    expect(rpc[0][0]).toBe('fail_billing_order')
  })

  it('imza doğrulanamazsa asla kaydedilmez', async () => {
    const { db, rpc } = fakeDb([{ id: 'o1', gross_kurus: 49900, provider_token: 't1', created_at: hoursAgo(2) }])
    await reconcileTokenedOrders(db, deps(ok, false), NOW)
    expect(rpc.map(r => r[0])).not.toContain('settle_billing_order')
  })

  it('sorgu ağ hatası verirse siparişe dokunulmaz', async () => {
    const { db, rpc } = fakeDb([{ id: 'o1', gross_kurus: 49900, provider_token: 't1', created_at: hoursAgo(30) }])
    expect(await reconcileTokenedOrders(db, deps(new Error('ağ')), NOW)).toMatchObject({ pending: 1 })
    expect(rpc).toEqual([])
  })

  it('istek düzeyinde hata: 24 saatten genç beklenir, yaşlı kapanır', async () => {
    const fail: CheckoutFormResult = { status: 'failure', errorMessage: 'Token süresi doldu' }
    const young = fakeDb([{ id: 'o1', gross_kurus: 49900, provider_token: 't1', created_at: hoursAgo(3) }])
    expect(await reconcileTokenedOrders(young.db, deps(fail), NOW)).toMatchObject({ pending: 1 })
    expect(young.rpc).toEqual([])

    const old = fakeDb([{ id: 'o1', gross_kurus: 49900, provider_token: 't1', created_at: hoursAgo(25) }])
    expect(await reconcileTokenedOrders(old.db, deps(fail), NOW)).toMatchObject({ failed: 1 })
    expect(old.rpc).toEqual([['fail_billing_order', { p_order_id: 'o1', p_reason: expect.stringContaining('Token süresi doldu') }]])
  })

  it('callback ve cron aynı işleme yolunu kullanır', () => {
    expect(readRepo('apps/web/app/api/billing/callback/route.ts')).toContain('applyCheckoutResult')
    const cron = readRepo('apps/web/app/api/cron/hatirlatmalar/route.ts')
    expect(cron).toContain('reconcileTokenedOrders')
    expect(cron).toContain("job: 'siparis-mutabakat'")
  })
})
