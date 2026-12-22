import * as Sentry from '@sentry/nextjs'
import { onlyIntegrations, sentryOptions } from '@/lib/sentry/options'

// Edge'de yalnız middleware çalışıyor.
if (sentryOptions.dsn) {
  Sentry.init({
    ...sentryOptions,
    enableOpenTelemetrySetup: false,
    integrations: defaults => onlyIntegrations(defaults, ['RequestData', 'DistDirRewriteFrames']),
  })
}
