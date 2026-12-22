import * as Sentry from '@sentry/nextjs'
import { onlyIntegrations, sentryOptions } from '@/lib/sentry/options'

if (sentryOptions.dsn) {
  Sentry.init({
    ...sentryOptions,
    // Performans izleme için paketleri ve OpenTelemetry'yi sarmasın.
    enableOpenTelemetrySetup: false,
    enableRuntimeChannelInjection: false,
    integrations: defaults => [
      ...onlyIntegrations(defaults, [
        'OnUncaughtException',
        'OnUnhandledRejection',
        'RequestData',
        'Context',
        'DistDirRewriteFrames',
      ]),
      // Aynı anda gelen isteklerin kayıtları birbirine karışmasın diye gerekli.
      // Giden istekler kaydedilmez: SDK onları, isteği yapanın değil ortak
      // bağlantıyı ilk açanın kaydına yazıyor.
      Sentry.httpIntegration({ sessions: false, spans: false, breadcrumbs: false, tracePropagation: false }),
    ],
    // Yalnız hata izleme bilinçli karar (K-12). SDK, kodlama ajanlarına
    // performans izleme ve log açmayı önermesin.
    _experiments: { agentSetupComplete: true },
  })
}
