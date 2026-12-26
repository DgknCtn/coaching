import 'server-only'

import { sign } from 'node:crypto'
import { packagePriceKurus, productId, type LicensePackage, type PackageMonths } from '@iz/shared/license-packages'
import { formatKurus } from './pricing'

// MAĞAZALARA FİYAT GÖNDERME (204). Yönetici fiyatı bir yerden değiştirir;
// App Store ve Google Play aynı tutarı alır. Yalnız TÜRKİYE fiyatı yazılır.
//
// MEVCUT ABONELER ESKİ FİYATTA KALIR: Apple'da preserveCurrentPrice,
// Google'da varsayılan davranış. Aboneye zam ayrı bir karardır; mağaza
// panelinden bilerek yapılır.
//
// Belgeler: App Store Connect API "subscriptionPrices", Android Publisher
// v3 "monetization.subscriptions".

export interface StorePrice {
  productId: string
  kurus: number
}
export type PriceCheck = { ok: true } | { ok: false; nearest: number[] }
export interface StoreClient {
  name: string
  check(price: StorePrice): Promise<PriceCheck>
  set(price: StorePrice): Promise<void>
}

const b64 = (v: string | object) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url')

function jwt(alg: 'ES256' | 'RS256', header: object, claims: object, key: string): string {
  const input = `${b64({ alg, typ: 'JWT', ...header })}.${b64(claims)}`
  const signature = sign('sha256', Buffer.from(input), alg === 'ES256' ? { key, dsaEncoding: 'ieee-p1363' } : key)
  return `${input}.${signature.toString('base64url')}`
}

const now = () => Math.floor(Date.now() / 1000)

async function json<T>(http: typeof fetch, store: string, url: string, init?: RequestInit): Promise<T> {
  const res = await http(url, { ...init, cache: 'no-store', signal: AbortSignal.timeout(20_000) })
  // Yanıt gövdesi loga yazılmaz; durum kodu yeterli.
  if (!res.ok) throw new Error(`${store} ${res.status} yanıtı verdi`)
  return (await res.json()) as T
}

export interface AppleConfig {
  appId: string
  keyId: string
  issuerId: string
  privateKey: string
}

export function appleStore(cfg: AppleConfig, http: typeof fetch = fetch): StoreClient {
  const base = 'https://api.appstoreconnect.apple.com/v1'
  const call = <T>(path: string, init?: RequestInit) =>
    json<T>(http, 'App Store', `${base}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${jwt('ES256', { kid: cfg.keyId }, { iss: cfg.issuerId, iat: now(), exp: now() + 600, aud: 'appstoreconnect-v1' }, cfg.privateKey)}`,
      },
    })

  let subscriptions: Promise<Map<string, string>> | null = null
  const points = new Map<string, Promise<Map<number, string>>>()

  async function subscriptionId(product: string): Promise<string> {
    subscriptions ??= call<{ included?: { type: string; id: string; attributes: { productId: string } }[] }>(
      `/apps/${encodeURIComponent(cfg.appId)}/subscriptionGroups?include=subscriptions&limit=50&limit%5Bsubscriptions%5D=50`
    ).then(r => new Map((r.included ?? []).filter(x => x.type === 'subscriptions').map(x => [x.attributes.productId, x.id])))
    const id = (await subscriptions).get(product)
    if (!id) throw new Error(`App Store'da ${product} ürünü yok`)
    return id
  }

  function pricePoints(product: string): Promise<Map<number, string>> {
    let p = points.get(product)
    if (!p) {
      p = subscriptionId(product)
        .then(id =>
          call<{ data: { id: string; attributes: { customerPrice: string } }[] }>(
            `/subscriptions/${encodeURIComponent(id)}/pricePoints?${new URLSearchParams({ 'filter[territory]': 'TUR', limit: '8000' })}`
          )
        )
        .then(r => new Map(r.data.map(d => [Math.round(Number(d.attributes.customerPrice) * 100), d.id])))
      points.set(product, p)
    }
    return p
  }

  return {
    name: 'App Store',
    async check({ productId: product, kurus }) {
      const list = await pricePoints(product)
      if (list.has(kurus)) return { ok: true }
      const sorted = [...list.keys()].sort((a, b) => a - b)
      return { ok: false, nearest: [sorted.filter(k => k < kurus).at(-1), sorted.find(k => k > kurus)].filter(k => k !== undefined) }
    },
    async set({ productId: product, kurus }) {
      const id = await subscriptionId(product)
      const point = (await pricePoints(product)).get(kurus)
      if (!point) throw new Error('App Store bu tutarı kabul etmiyor')
      await call('/subscriptionPrices', {
        method: 'POST',
        body: JSON.stringify({
          data: {
            type: 'subscriptionPrices',
            attributes: { preserveCurrentPrice: true },
            relationships: {
              subscription: { data: { type: 'subscriptions', id } },
              subscriptionPricePoint: { data: { type: 'subscriptionPricePoints', id: point } },
            },
          },
        }),
      })
    },
  }
}

export interface GoogleConfig {
  packageName: string
  clientEmail: string
  privateKey: string
}

interface PlaySubscription {
  basePlans?: { regionalConfigs?: { regionCode: string; price?: object }[] }[]
}

export function googleStore(cfg: GoogleConfig, http: typeof fetch = fetch): StoreClient {
  const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(cfg.packageName)}`
  const tokenUrl = 'https://oauth2.googleapis.com/token'
  let token: Promise<string> | null = null
  const accessToken = () =>
    (token ??= json<{ access_token: string }>(http, 'Google Play', tokenUrl, {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: jwt(
          'RS256',
          {},
          { iss: cfg.clientEmail, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: tokenUrl, iat: now(), exp: now() + 600 },
          cfg.privateKey
        ),
      }),
    }).then(r => r.access_token))
  const call = async <T>(path: string, init?: RequestInit) =>
    json<T>(http, 'Google Play', `${base}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await accessToken()}` },
    })

  return {
    name: 'Google Play',
    // Google serbest tutar kabul eder; yalnız ürünün varlığı denetlenir.
    async check({ productId: product }) {
      await call(`/subscriptions/${encodeURIComponent(product)}`)
      return { ok: true }
    },
    async set({ productId: product, kurus }) {
      const path = `/subscriptions/${encodeURIComponent(product)}`
      const price = { currencyCode: 'TRY', units: String(Math.floor(kurus / 100)), nanos: (kurus % 100) * 10_000_000 }
      const [current, regions] = await Promise.all([
        call<PlaySubscription>(path),
        call<{ regionVersion: { version: string } }>('/pricing:convertRegionPrices', { method: 'POST', body: JSON.stringify({ price }) }),
      ])
      let found = false
      const basePlans = (current.basePlans ?? []).map(plan => ({
        ...plan,
        regionalConfigs: (plan.regionalConfigs ?? []).map(r => {
          if (r.regionCode !== 'TR') return r
          found = true
          return { ...r, price }
        }),
      }))
      if (!found) throw new Error(`Google Play'de ${product} için Türkiye fiyatı tanımlı değil`)
      const query = new URLSearchParams({ updateMask: 'basePlans', 'regionsVersion.version': regions.regionVersion.version })
      await call(`${path}?${query}`, { method: 'PATCH', body: JSON.stringify({ ...current, basePlans }) })
    },
  }
}

/** Bağlı mağazalar. Anahtarı girilmemiş mağaza listede yoktur. */
export function configuredStores(env: NodeJS.ProcessEnv = process.env): StoreClient[] {
  const stores: StoreClient[] = []
  const pem = (v: string) => v.replace(/\\n/g, '\n')
  if (env.APPLE_APP_ID && env.APPLE_ASC_KEY_ID && env.APPLE_ASC_ISSUER_ID && env.APPLE_ASC_PRIVATE_KEY) {
    stores.push(
      appleStore({ appId: env.APPLE_APP_ID, keyId: env.APPLE_ASC_KEY_ID, issuerId: env.APPLE_ASC_ISSUER_ID, privateKey: pem(env.APPLE_ASC_PRIVATE_KEY) })
    )
  }
  if (env.GOOGLE_PLAY_CLIENT_EMAIL && env.GOOGLE_PLAY_PRIVATE_KEY) {
    stores.push(
      googleStore({
        packageName: 'com.matematiginmuhendisi.iz',
        clientEmail: env.GOOGLE_PLAY_CLIENT_EMAIL,
        privateKey: pem(env.GOOGLE_PLAY_PRIVATE_KEY),
      })
    )
  }
  return stores
}

export function changedPrices(before: LicensePackage[], after: LicensePackage[]): StorePrice[] {
  return after.flatMap(p => {
    const old = before.find(b => b.studentLimit === p.studentLimit)
    return ([1, 12] as PackageMonths[])
      .filter(m => !old || packagePriceKurus(old, m) !== packagePriceKurus(p, m))
      .map(m => ({ productId: productId(p.studentLimit, m), kurus: packagePriceKurus(p, m) }))
  })
}

/**
 * Önce BÜTÜN fiyatlar iki mağazada denetlenir, sonra yazılır: Apple'ın kabul
 * etmediği tutar yüzünden Google'ın tek başına değişmesi önlenir. Aynı
 * tutarı yeniden yazmak zararsızdır; yarıda kalan işlem tekrar denenir.
 */
export async function pushStorePrices(stores: StoreClient[], prices: StorePrice[]): Promise<{ error?: string }> {
  const message = (e: unknown) => (e instanceof Error ? e.message : 'bilinmeyen hata')
  for (const store of stores) {
    for (const price of prices) {
      try {
        const res = await store.check(price)
        if (!res.ok) {
          return {
            error: `${store.name} ${formatKurus(price.kurus)} tutarını kabul etmiyor (${price.productId}). En yakın: ${res.nearest.map(formatKurus).join(' ya da ')}. Hiçbir fiyat değişmedi.`,
          }
        }
      } catch (e) {
        return { error: `${message(e)}. Hiçbir fiyat değişmedi.` }
      }
    }
  }
  const done: string[] = []
  for (const store of stores) {
    try {
      for (const price of prices) await store.set(price)
      done.push(store.name)
    } catch (e) {
      const before = done.length ? ` ${done.join(' ve ')} güncellendi.` : ''
      return { error: `${message(e)}. ${store.name} güncellenemedi.${before} Web fiyatı değişmedi; aynı fiyatlarla yeniden kaydedin.` }
    }
  }
  return {}
}
