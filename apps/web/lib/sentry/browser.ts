import * as Sentry from '@sentry/nextjs'
import { onlyIntegrations, sentryOptions } from './options'

// TARAYICI SDK'SI (yaklaşık 40 kB). Doğrudan import EDİLMEZ: sayfaların ilk
// yüküne girer. instrumentation-client.ts ve lib/observability.ts gerektiğinde
// `import()` ile indirir; ilk indiren başlatmış olur.

Sentry.init({
  ...sentryOptions,
  integrations: defaults => [
    ...onlyIntegrations(defaults, ['GlobalHandlers', 'HttpContext', 'NextjsClientStackFrameNormalization']),
    // Tıklama kaydı kapalı: düğme etiketlerinde öğrenci adı olabiliyor.
    Sentry.breadcrumbsIntegration({ dom: false }),
  ],
  // Bağlantının kopması uygulama hatası değil; telefonda sık olur.
  ignoreErrors: [
    /^Failed to fetch$/,
    /^Load failed$/,
    /^NetworkError when attempting to fetch resource\.?$/,
    /^The network connection was lost\.?$/,
    /^The Internet connection appears to be offline\.?$/,
    /^AbortError/,
  ],
  // Kullanıcının tarayıcı eklentileri.
  denyUrls: [/^(chrome|moz|safari|safari-web)-extension:/i],
})

export const captureException = Sentry.captureException
