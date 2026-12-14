import * as Sentry from '@sentry/react-native'
import Constants from 'expo-constants'
import * as Updates from 'expo-updates'
import { env } from '@/lib/env'
import { scrubBreadcrumb, scrubEvent } from '@/lib/sentry-scrub'

// HATA İZLEME (K-12: Sentry, AB bölgesi · docs/mobile-plan.md §7).
//
// DSN YOKSA HİÇ BAŞLAMAZ: hesap açılmadan da uygulama derlenir ve çalışır;
// hata yalnız cihazda kalır. DSN gelince yalnız teknik kayıt gider:
//   - sendDefaultPii kapalı; kullanıcı kimliği hiç eklenmez.
//   - Ekran görüntüsü, görünüm ağacı, oturum kaydı (replay) yok.
//   - Her olay ve breadcrumb sentry-scrub.ts'ten geçer.
//   - Performans izleme kapalı (tracesSampleRate 0); kota hatalara kalsın.
//
// SÜRÜM ADI ELLE VERİLMEZ: SDK'nın ürettiği release/dist, derlemede
// yüklenen source map'lerle eşleşir; elle verilirse satır bilgisi kopar.
// OTA'yı ayırt etmek için runtimeVersion ve güncelleme kimliği etiket olur.

export const sentryEnabled = Boolean(env.sentryDsn)

export function initSentry(): void {
  if (!env.sentryDsn) return
  const variant = (Constants.expoConfig?.extra as { variant?: string } | undefined)?.variant ?? 'development'
  Sentry.init({
    dsn: env.sentryDsn,
    environment: variant,
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    reportAccessibilityIdentifier: false,
    tracesSampleRate: 0,
    enableAutoSessionTracking: true,
    beforeSend: event => scrubEvent(event),
    beforeBreadcrumb: crumb => scrubBreadcrumb(crumb),
  })
  const scope = Sentry.getGlobalScope()
  if (Updates.runtimeVersion) scope.setTag('runtime-version', Updates.runtimeVersion)
  if (Updates.updateId) scope.setTag('expo-update-id', Updates.updateId)
  scope.setTag('expo-is-embedded-update', String(Updates.isEmbeddedLaunch))
}

/** Yakalanan hatayı (ErrorBoundary) kaydeder; Sentry kapalıyken bir şey yapmaz. */
export function reportError(error: unknown): void {
  if (sentryEnabled) Sentry.captureException(error)
}

export { Sentry }
