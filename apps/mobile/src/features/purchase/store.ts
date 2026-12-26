import { Platform } from 'react-native'
import Purchases, { PRODUCT_CATEGORY, type PurchasesStoreProduct } from 'react-native-purchases'

import { productId, type LicensePackage, type PackageMonths, type PurchaseState } from '@iz/shared/license-packages'

// MAĞAZA KATMANI. RevenueCat yalnız satın almayı başlatır; planı telefon değil
// sunucu açar (/api/mobile/purchase). Kimlik = çalışma alanının kimliği: ad,
// e-posta ya da telefon gönderilmez. SDK, plan ekranı açılana dek başlamaz.

let configuredFor: string | null = null

export async function connectStore(apiKey: string, workspaceId: string): Promise<void> {
  if (configuredFor === workspaceId) return
  if (configuredFor === null) Purchases.configure({ apiKey, appUserID: workspaceId, automaticDeviceIdentifierCollectionEnabled: false })
  else await Purchases.logIn(workspaceId)
  configuredFor = workspaceId
}

export type StoreProducts = Record<string, PurchasesStoreProduct>

/** Google kimliğe temel plan ekler (iz_5_aylik:aylik); anahtar yalın kimlik. */
export async function loadProducts(packages: LicensePackage[]): Promise<StoreProducts> {
  const ids = packages.flatMap(p => ([1, 12] as PackageMonths[]).map(m => productId(p.studentLimit, m)))
  const products = await Purchases.getProducts(ids, PRODUCT_CATEGORY.SUBSCRIPTION)
  if (products.length === 0) throw new Error('Mağazadan paketler alınamadı.')
  return Object.fromEntries(products.map(p => [p.identifier.split(':')[0], p]))
}

/** Vazgeçildiyse false. Google'da süren abonelik DEĞİŞTİRİLİR, ikincisi açılmaz. */
export async function buy(product: PurchasesStoreProduct, current: PurchaseState['store']): Promise<boolean> {
  const replace =
    Platform.OS === 'android' && current?.store === 'play_store'
      ? { oldProductIdentifier: productId(current.studentLimit, current.months === 12 ? 12 : 1) }
      : null
  try {
    await Purchases.purchaseStoreProduct(product, replace)
    return true
  } catch (e) {
    if ((e as { userCancelled?: boolean }).userCancelled) return false
    throw e
  }
}

export const restore = () => Purchases.restorePurchases()
export const manage = () => Purchases.showManageSubscriptions()
