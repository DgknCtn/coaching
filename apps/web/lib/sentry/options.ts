import type { ErrorEvent, EventHint, ExhaustiveDataCollection } from '@sentry/nextjs'
import { scrubBreadcrumb, scrubEvent } from './scrub'

// HATA İZLEME: tarayıcı, sunucu ve edge için ortak ayarlar (K-12: Sentry,
// AB bölgesi). Başlatan dosyalar: lib/sentry/browser.ts,
// sentry.server.config.ts, sentry.edge.config.ts.
//
// DSN YOKSA HİÇ BAŞLAMAZ: yerelde ve CI'da kapalıdır, hata yalnız konsolda
// kalır. Denemek için .env.local'e NEXT_PUBLIC_SENTRY_DSN eklenir.
//
// YALNIZ HATA: performans izleme, ekran kaydı (replay), log ve oturum
// sayımı yok. Öğrencilerin bir kısmı reşit değil; kota da hatalara kalır.

/** SDK'nın kendiliğinden topladıkları. Hepsi kapalı; tarayıcı türü hariç. */
const dataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: { allow: ['User-Agent'] }, response: false },
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
  frameContextLines: 0,
  // Yeni bir SDK sürümü yeni bir alan eklerse typecheck burada durur;
  // toplanıp toplanmayacağına o zaman karar verilir.
} satisfies ExhaustiveDataCollection

/** Sunucuda çıkan hata tarayıcıya `digest` ile gelir; aslı sunucuda kaydedildi. */
function isRecordedOnServer(error: unknown): boolean {
  return typeof window !== 'undefined' && typeof error === 'object' && error !== null && 'digest' in error
}

export const sentryOptions = {
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  dataCollection,
  // Supabase, iyzico gibi dış servislere izleme başlığı eklenmesin.
  tracePropagationTargets: [],
  // Hata yoksa Sentry'ye hiç bağlanılmasın.
  sendClientReports: false,
  // Hata mesajına sunucu adı eklemesin; mesajı uygulama da okuyor.
  enhanceFetchErrorMessages: false as const,
  beforeBreadcrumb: scrubBreadcrumb,
  beforeSend: (event: ErrorEvent, hint: EventHint) =>
    isRecordedOnServer(hint.originalException) ? null : scrubEvent(event),
}

const CORE = ['EventFilters', 'FunctionToString', 'LinkedErrors', 'Dedupe']

/**
 * SDK'nın varsayılan modüllerinden yalnız adı verilenler. İzin listesi:
 * yeni bir sürümle gelen modül kendiliğinden devreye girmesin.
 */
export function onlyIntegrations<T extends { name: string }>(defaults: T[], names: string[]): T[] {
  const allowed = new Set([...CORE, ...names])
  return defaults.filter(integration => allowed.has(integration.name))
}
