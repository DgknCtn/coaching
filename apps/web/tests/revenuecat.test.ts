import { createHmac } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { currentSubscription, eventWorkspaces, syncWorkspace, verifyWebhook } from '@/lib/billing/revenuecat'

vi.mock('server-only', () => ({}))

const W = '00000000-0000-4000-8000-000000000001'
const W2 = '00000000-0000-4000-8000-000000000002'
const NOW = new Date('2027-01-10T12:00:00Z')
const row = (over: Record<string, unknown> = {}) => ({
  store: 'app_store', purchase_date: '2027-01-01T00:00:00Z', expires_date: '2027-02-01T00:00:00Z', grace_period_expires_date: null,
  unsubscribe_detected_at: null, refunded_at: null, is_sandbox: false, store_transaction_id: 1000001, ownership_type: 'PURCHASED', ...over,
})

describe('webhook imzası', () => {
  const secret = 'gizli'
  const body = '{"event":{}}'
  const t = Math.floor(NOW.getTime() / 1000)
  const header = (ts: number, b = body, s = secret) => `t=${ts},v1=${createHmac('sha256', s).update(`${ts}.${b}`).digest('hex')}`

  it('doğru imza geçer', () => expect(verifyWebhook(body, header(t), secret, NOW)).toBe(true))
  it('değişen gövde, yanlış anahtar, eski zaman ve eksik başlık geçmez', () => {
    expect(verifyWebhook(body + ' ', header(t), secret, NOW)).toBe(false)
    expect(verifyWebhook(body, header(t, body, 'x'), secret, NOW)).toBe(false)
    expect(verifyWebhook(body, header(t - 3600), secret, NOW)).toBe(false)
    expect(verifyWebhook(body, null, secret, NOW)).toBe(false)
    expect(verifyWebhook(body, `t=${t},v1=kisa`, secret, NOW)).toBe(false)
  })
})

describe('bildirimdeki alanlar', () => {
  it('kullanıcı ve taşınma alanları; UUID olmayan atlanır, tekrar etmez', () => {
    expect(eventWorkspaces({ event: { type: 'RENEWAL', app_user_id: W } })).toEqual([W])
    expect(eventWorkspaces({ event: { type: 'TRANSFER', transferred_from: [W, '$RCAnonymousID:abc'], transferred_to: [W2, W] } })).toEqual([W, W2])
    expect(eventWorkspaces({ event: { type: 'TEST', app_user_id: 'x' } })).toEqual([])
    expect(eventWorkspaces(null)).toEqual([])
  })
})

describe('geçerli abonelik', () => {
  it('ürün kimliğinden sınır ve süre çıkar', () => {
    expect(currentSubscription({ iz_10_yillik: row() }, NOW)).toMatchObject({ store: 'app_store', studentLimit: 10, months: 12, willRenew: true, reference: '1000001' })
  })
  it('paket büyütülünce son alınan geçerli', () => {
    const s = currentSubscription({ iz_5_aylik: row(), iz_20_aylik: row({ purchase_date: '2027-01-09T00:00:00Z' }) }, NOW)
    expect(s?.studentLimit).toBe(20)
  })
  it('bitmiş yeni kayıt süren eskiyi gölgelemez', () => {
    const s = currentSubscription({ iz_5_yillik: row(), iz_20_aylik: row({ purchase_date: '2027-01-05T00:00:00Z', expires_date: '2027-01-06T00:00:00Z' }) }, NOW)
    expect(s?.studentLimit).toBe(5)
  })
  it('iptal süre sonuna kadar sürer; ödeme sorunu ek süreyi kullanır', () => {
    expect(currentSubscription({ iz_5_aylik: row({ unsubscribe_detected_at: '2027-01-02T00:00:00Z' }) }, NOW)).toMatchObject({ willRenew: false, expiresAt: '2027-02-01T00:00:00Z' })
    expect(currentSubscription({ iz_5_aylik: row({ expires_date: '2027-01-09T00:00:00Z', grace_period_expires_date: '2027-01-20T00:00:00Z' }) }, NOW)?.expiresAt).toBe('2027-01-20T00:00:00Z')
  })
  it('iade, başka mağaza, aile paylaşımı ve yabancı ürün sayılmaz', () => {
    expect(currentSubscription({ iz_5_aylik: row({ refunded_at: '2027-01-02T00:00:00Z' }) }, NOW)).toBeNull()
    expect(currentSubscription({ iz_5_aylik: row({ store: 'promotional' }) }, NOW)).toBeNull()
    expect(currentSubscription({ iz_5_aylik: row({ ownership_type: 'FAMILY_SHARED' }) }, NOW)).toBeNull()
    expect(currentSubscription({ baska: row() }, NOW)).toBeNull()
  })
})

describe('eşitleme', () => {
  const run = async (subscriptions: object, status = 200) => {
    const rpc = vi.fn(async () => ({ data: {}, error: null }))
    const http = vi.fn(async () => new Response(JSON.stringify({ request_date: NOW.toISOString(), subscriber: { subscriptions } }), { status }))
    await syncWorkspace({ rpc } as never, W, 'anahtar', http as never)
    return rpc.mock.calls[0] as unknown as [string, Record<string, unknown>]
  }
  it('durumu RevenueCat saatinden yazar', async () => {
    const [fn, args] = await run({ iz_5_aylik: row() })
    expect(fn).toBe('apply_store_subscription')
    expect(args).toMatchObject({ p_workspace_id: W, p_observed_at: NOW.toISOString(), p_product_id: 'iz_5_aylik', p_student_count: 5, p_months: 1 })
  })
  it('abonelik yoksa mağaza alanı boş gider', async () => {
    const [, args] = await run({})
    expect(args).toEqual({ p_workspace_id: W, p_observed_at: NOW.toISOString() })
  })
  it('RevenueCat hatasında hiçbir şey yazmaz, hata fırlatır', async () => {
    await expect(run({}, 500)).rejects.toThrow('500')
  })
})
