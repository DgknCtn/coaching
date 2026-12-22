import { captureRequestError } from '@sentry/nextjs'

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') await import('./sentry.server.config')
  if (process.env.NEXT_RUNTIME === 'edge') await import('./sentry.edge.config')
}

/** Sayfa, API ucu, sunucu eylemi ve middleware'de yakalanmamış hatalar. */
export const onRequestError = captureRequestError
