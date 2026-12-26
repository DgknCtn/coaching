// MOBİL UYGULAMA SÜRÜM KURALLARI (docs/mobile-plan.md §7.3).
//
// `minVersion` altındaki uygulama açılışta "Güncelleme gerekli" ekranı
// gösterir ve mağazaya yönlendirir. Yalnız güvenlik ya da uyumsuz API
// değişikliğinde yükseltin; her sürümde değil. Kişisel veri yok.
export const MOBILE_CONFIG = {
  minVersion: { ios: '0.1.0', android: '0.1.0' },
  // Mağaza sayfası; uygulama yayımlanınca doldurulur (F8). Boşsa güncelleme
  // ekranı yalnız "mağazadan güncelleyin" der.
  storeUrl: { ios: null as string | null, android: null as string | null },
  maintenance: null as string | null,
} as const

/** Uygulamadan hesap açma. U6'ya (mağaza içi satın alma) kadar kapalı kalır. */
export const mobileSignupOpen = () => process.env.MOBILE_SIGNUP === '1'

/**
 * Uygulama içi satın alma (204). Anahtarlar RevenueCat'in HERKESE AÇIK SDK
 * anahtarlarıdır (gizli anahtar değil). Sunucu eşitlemesi kurulmadan açılmaz:
 * ödeme alınıp planın açılmaması ihtimali kalmasın.
 */
export function mobilePurchaseKeys(env: NodeJS.ProcessEnv = process.env): { ios: string | null; android: string | null } {
  if (!env.REVENUECAT_SECRET_KEY || !env.REVENUECAT_WEBHOOK_SECRET) return { ios: null, android: null }
  const pub = (v: string | undefined, prefix: string) => (v?.startsWith(prefix) ? v : null)
  return { ios: pub(env.REVENUECAT_IOS_KEY, 'appl_'), android: pub(env.REVENUECAT_ANDROID_KEY, 'goog_') }
}

export { versionAtLeast } from '@iz/shared/version'
