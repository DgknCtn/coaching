// MOBİL UYGULAMA SÜRÜM KURALLARI (docs/mobile-plan.md §7.3).
//
// `minVersion` altındaki uygulama açılışta "Güncelleme gerekli" ekranı
// gösterir ve mağazaya yönlendirir. Yalnız güvenlik ya da uyumsuz API
// değişikliğinde yükseltin; her sürümde değil. Kişisel veri yok.
export const MOBILE_CONFIG = {
  minVersion: { ios: '0.1.0', android: '0.1.0' },
  maintenance: null as string | null,
} as const

export { versionAtLeast } from '@iz/shared/version'
