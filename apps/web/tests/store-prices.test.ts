import { generateKeyPairSync } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_PACKAGES } from '@iz/shared/license-packages'
import { appleStore, changedPrices, googleStore, pushStorePrices, type StoreClient } from '@/lib/billing/store-prices'
import { packagesDraftError } from '@/lib/billing/packages-validate'

vi.mock('server-only', () => ({}))

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })
const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' }) as string
const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }) as string

describe('App Store', () => {
  const calls: { url: string; init?: RequestInit }[] = []
  const http = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init })
    if (url.includes('/subscriptionGroups')) {
      return ok({ data: [], included: [{ type: 'subscriptions', id: 's5', attributes: { productId: 'iz_5_aylik' } }] })
    }
    if (url.includes('/pricePoints')) {
      return ok({ data: [{ id: 'p1', attributes: { customerPrice: '4699.99' } }, { id: 'p2', attributes: { customerPrice: '4749.99' } }, { id: 'p3', attributes: { customerPrice: '4799.99' } }] })
    }
    return new Response('{}', { status: 201 })
  }) as typeof fetch
  const store = appleStore({ appId: '1', keyId: 'k', issuerId: 'i', privateKey: ec }, http)

  it('listede olmayan tutarda en yakın iki fiyatı söyler, yazmaz', async () => {
    calls.length = 0
    expect(await store.check({ productId: 'iz_5_aylik', kurus: 475_000 })).toEqual({ ok: false, nearest: [474_999, 479_999] })
    expect(calls.every(c => (c.init?.method ?? 'GET') === 'GET')).toBe(true)
    expect(calls.some(c => decodeURIComponent(c.url).includes('filter[territory]=TUR'))).toBe(true)
  })
  it('yeni fiyatı yazar, mevcut abonenin fiyatını korur', async () => {
    calls.length = 0
    await store.set({ productId: 'iz_5_aylik', kurus: 474_999 })
    const post = calls.find(c => c.init?.method === 'POST')!
    const body = JSON.parse(String(post.init!.body))
    expect(body.data.attributes).toEqual({ preserveCurrentPrice: true })
    expect(body.data.relationships.subscriptionPricePoint.data.id).toBe('p2')
    expect(body.data.relationships.subscription.data.id).toBe('s5')
  })
  it('mağazada açılmamış ürünü adıyla söyler', async () => {
    await expect(store.set({ productId: 'iz_50_aylik', kurus: 1 })).rejects.toThrow('iz_50_aylik')
  })
})

describe('Google Play', () => {
  it('yalnız Türkiye fiyatını değiştirir, diğer ülkeler durur', async () => {
    const calls: { url: string; init?: RequestInit }[] = []
    const http = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init })
      if (url.includes('oauth2')) return ok({ access_token: 't' })
      if (url.includes('convertRegionPrices')) return ok({ regionVersion: { version: '2025/03' } })
      if (!init?.method || init.method === 'GET') {
        return ok({ productId: 'iz_5_aylik', basePlans: [{ basePlanId: 'aylik', state: 'ACTIVE', regionalConfigs: [
          { regionCode: 'TR', newSubscriberAvailability: true, price: { currencyCode: 'TRY', units: '4750' } },
          { regionCode: 'DE', newSubscriberAvailability: true, price: { currencyCode: 'EUR', units: '99' } },
        ] }] })
      }
      return ok({})
    }) as typeof fetch
    await googleStore({ packageName: 'a.b', clientEmail: 'e@x', privateKey: rsa }, http).set({ productId: 'iz_5_aylik', kurus: 474_999 })
    const patch = calls.find(c => c.init?.method === 'PATCH')!
    expect(decodeURIComponent(patch.url)).toContain('updateMask=basePlans')
    expect(decodeURIComponent(patch.url)).toContain('regionsVersion.version=2025/03')
    const [tr, de] = JSON.parse(String(patch.init!.body)).basePlans[0].regionalConfigs
    expect(tr.price).toEqual({ currencyCode: 'TRY', units: '4749', nanos: 990_000_000 })
    expect(de.price.units).toBe('99')
  })
})

describe('sıra: önce hepsi denetlenir, sonra yazılır', () => {
  const next = DEFAULT_PACKAGES.map(p => (p.studentLimit === 5 ? { ...p, monthlyKurus: 480_000 } : p))
  const fake = (name: string, over: Partial<StoreClient> = {}): StoreClient & { set: ReturnType<typeof vi.fn> } =>
    ({ name, check: vi.fn(async () => ({ ok: true as const })), set: vi.fn(async () => {}), ...over }) as never

  it('yalnız değişen fiyatlar', () => {
    expect(changedPrices(DEFAULT_PACKAGES, next)).toEqual([{ productId: 'iz_5_aylik', kurus: 480_000 }])
  })
  it('biri kabul etmezse hiçbirine yazılmaz', async () => {
    const a = fake('App Store', { check: async () => ({ ok: false, nearest: [479_999, 484_999] }) })
    const g = fake('Google Play')
    const res = await pushStorePrices([g, a], changedPrices(DEFAULT_PACKAGES, next))
    expect(res.error).toContain('4.799,99')
    expect(g.set).not.toHaveBeenCalled()
  })
  it('yarıda kalırsa hangisinin değiştiğini söyler', async () => {
    const g = fake('Google Play')
    const a = fake('App Store', { set: vi.fn(async () => { throw new Error('503') }) })
    const res = await pushStorePrices([g, a], changedPrices(DEFAULT_PACKAGES, next))
    expect(res.error).toContain('App Store')
    expect(res.error).toContain('Google Play güncellendi')
  })
})

describe('taslak denetimi (SQL ile aynı kurallar)', () => {
  it('varsayılan geçerli; ters sıralama ve pahalı yıllık reddedilir', () => {
    expect(packagesDraftError(DEFAULT_PACKAGES)).toBeNull()
    expect(packagesDraftError([{ studentLimit: 5, monthlyKurus: 1000, yearlyKurus: 12_001 }])).toContain('yıllık')
    expect(packagesDraftError([DEFAULT_PACKAGES[1], { ...DEFAULT_PACKAGES[2], monthlyKurus: 1000, yearlyKurus: 9000 }])).toContain('Büyük paket')
    expect(packagesDraftError([{ studentLimit: 5, monthlyKurus: NaN, yearlyKurus: 9000 }])).toContain('5 öğrencilik')
  })
})
