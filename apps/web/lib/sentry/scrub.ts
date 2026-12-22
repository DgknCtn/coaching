import type { Breadcrumb, ErrorEvent, StackFrame } from '@sentry/nextjs'
import { scrubText, scrubUrl } from '@iz/shared/scrub'

// SENTRY'YE GİDEN OLAYIN SON SÜZGECİ (K-12 · docs/mobile-plan.md §7).
//
// İZİN LİSTESİ, YASAK LİSTESİ DEĞİL: burada adı geçmeyen alan gitmez.
// SDK 11. sürümde IP, çerez ve istek gövdesini varsayılan olarak toplamaya
// başladı; ileride eklenecek yeni bir alan da kendiliğinden kayda girmesin.

const EVENT_FIELDS = [
  'event_id',
  'timestamp',
  'platform',
  'level',
  'environment',
  'release',
  'dist',
  'sdk',
  'fingerprint',
  // Kaynak haritası eşleşmesi.
  'debug_meta',
  // SDK'nın iç alanı; zarfa girmeden önce SDK siler.
  'sdkProcessingMetadata',
] as const

const CONTEXTS = ['trace', 'app', 'os', 'device', 'runtime', 'cloud_resource'] as const

const CRUMB_CATEGORIES = new Set(['navigation', 'fetch', 'xhr', 'sentry.event'])
const CRUMB_URLS = new Set(['url', 'from', 'to'])
const CRUMB_VALUES = new Set(['method', 'status_code'])

function pick<T extends object, K extends keyof T>(source: T, keys: readonly K[]): Pick<T, K> {
  const out = {} as Pick<T, K>
  for (const key of keys) if (source[key] !== undefined) out[key] = source[key]
  return out
}

const clean = (text: string | undefined) => (text === undefined ? undefined : scrubText(text))
const cleanUrl = (url: string | undefined) => (url === undefined ? undefined : scrubUrl(url))

/**
 * Öncesinde ne olduğu: gezinme ve ağ istekleri. Tıklama, yazma ve konsol
 * kayıtları geçmez; öğe etiketi ve log satırı öğrenci adı taşıyabilir.
 */
export function scrubBreadcrumb(crumb: Breadcrumb): Breadcrumb | null {
  if (!crumb.category || !CRUMB_CATEGORIES.has(crumb.category)) return null
  const data: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(crumb.data ?? {})) {
    if (CRUMB_URLS.has(key) && typeof value === 'string') data[key] = scrubUrl(value)
    else if (CRUMB_VALUES.has(key)) data[key] = value
  }
  return { ...pick(crumb, ['type', 'category', 'level', 'timestamp', 'event_id']), message: clean(crumb.message), data }
}

function scrubFrame(frame: StackFrame): StackFrame {
  // Derlenmiş dosyanın adresine dokunulmaz: harita eşleşmesi ona bağlı.
  // Satır içi betikte dosya adı sayfanın adresidir; o maskelenir.
  const file = (name: string | undefined) => (name?.includes('/_next/') ? name : cleanUrl(name))
  return { ...frame, filename: file(frame.filename), abs_path: file(frame.abs_path), vars: undefined }
}

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const { request, exception, contexts, tags, breadcrumbs } = event
  const nextjs = contexts?.nextjs
  const userAgent = Object.entries(request?.headers ?? {}).find(([name]) => name.toLowerCase() === 'user-agent')?.[1]

  return {
    type: undefined,
    ...pick(event, EVENT_FIELDS),
    // Boş konum bilerek: alan hiç yazılmazsa Sentry, saklamadığı IP'den
    // şehir türetip kayda ekliyor ("IP saklama" ayarı bunu önlemiyor).
    user: { geo: {} },
    message: clean(event.message),
    transaction: cleanUrl(event.transaction),
    tags: tags && Object.fromEntries(Object.entries(tags).map(([k, v]) => [k, typeof v === 'string' ? scrubText(v) : v])),
    request: request && {
      url: cleanUrl(request.url),
      method: request.method,
      // Hatanın hangi tarayıcıda çıktığı yalnız buradan anlaşılıyor.
      headers: userAgent ? { 'User-Agent': userAgent } : undefined,
    },
    contexts: contexts && {
      ...pick(contexts, CONTEXTS),
      ...(nextjs && {
        nextjs: {
          ...pick(nextjs, ['router_kind', 'router_path', 'route_type']),
          request_path: typeof nextjs.request_path === 'string' ? scrubUrl(nextjs.request_path) : undefined,
        },
      }),
    },
    exception: exception && {
      values: exception.values?.map(({ type, value, module, mechanism, stacktrace }) => ({
        type,
        value: clean(value),
        module,
        mechanism: mechanism && { ...mechanism, data: undefined },
        stacktrace: stacktrace && { ...stacktrace, frames: stacktrace.frames?.map(scrubFrame) },
      })),
    },
    breadcrumbs: breadcrumbs?.map(scrubBreadcrumb).filter(crumb => crumb !== null),
  }
}
