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

export { versionAtLeast } from '@iz/shared/version'
