// MERKEZÎ HATA KAYDI. Çağrı noktaları (hata sınırları, sunucu eylemleri)
// yalnız burayı bilir. Her hata yapısal JSON olarak konsola yazılır; Vercel
// çalışma zamanı loglarında toplar. Sentry açıksa (lib/sentry/options.ts)
// oraya da gider, kişisel veriden arındırılarak.

interface ReportContext {
  digest?: string
  source?: string
  /** Olağan durum (yanlış şifre, süresi dolmuş davet): Sentry'ye gitmez. */
  expected?: boolean
  [key: string]: unknown
}

// Sentry'ye etiket olarak giden alanlar. `message` BİLEREK YOK: AI Gateway
// çağrısı oraya servisin ham yanıtını koyuyor.
const TAGS = ['source', 'scope', 'kind', 'provider', 'action', 'code'] as const

/**
 * Supabase hataları düz nesnedir. Yalnız mesajı alınır: `details`, hataya
 * yol açan satırın değerlerini taşıyabiliyor.
 */
function toError(error: unknown): Error {
  if (error instanceof Error) return error
  const message = typeof error === 'object' && error !== null && 'message' in error ? error.message : error
  return new Error(String(message))
}

export function reportError(raw: unknown, context: ReportContext = {}) {
  const error = toError(raw)
  const payload = {
    level: 'error' as const,
    message: error.message,
    stack: error.stack,
    ...context,
    at: new Date().toISOString(),
  }

  // Sunucuda da istemcide de çalışır; Vercel her ikisini de toplar.
  console.error('[reportError]', JSON.stringify(payload))

  if (context.expected || !process.env.NEXT_PUBLIC_SENTRY_DSN) return
  const tags = Object.fromEntries(TAGS.filter(key => context[key] !== undefined).map(key => [key, String(context[key])]))
  // Gönderilemezse sessiz kalır: hata zaten konsola yazıldı.
  sendToSentry(error, tags).catch(() => {})
}

/** SDK `import()` ile gelir; tarayıcıda sayfaların ilk yüküne girmesin. */
async function sendToSentry(error: Error, tags: Record<string, string>) {
  const { captureException } =
    typeof window === 'undefined' ? await import('@sentry/nextjs') : await import('@/lib/sentry/browser')
  captureException(error, { tags })
}
