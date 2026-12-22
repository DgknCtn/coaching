// TARAYICIDA HATA İZLEME (lib/sentry/options.ts).
//
// SDK sayfanın açılışını yavaşlatmasın diye tarayıcı boşa çıkınca iner. O
// ana kadar çıkan hatalar bekletilir, SDK gelince gönderilir.

if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  const waiting: unknown[] = []
  const onError = (event: ErrorEvent) => waiting.push(event.error ?? event.message)
  const onRejection = (event: PromiseRejectionEvent) => waiting.push(event.reason)
  window.addEventListener('error', onError)
  window.addEventListener('unhandledrejection', onRejection)

  const start = async () => {
    const { captureException } = await import('@/lib/sentry/browser')
    // Bundan sonrasını SDK kendisi dinliyor.
    window.removeEventListener('error', onError)
    window.removeEventListener('unhandledrejection', onRejection)
    for (const error of waiting) captureException(error, { mechanism: { type: 'generic', handled: false } })
  }
  // Ağ yoksa SDK inmez; sayfa bundan etkilenmesin.
  const run = () => void start().catch(() => {})

  // Safari'de requestIdleCallback yok.
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(run, { timeout: 4000 })
  else setTimeout(run, 2000)
}

export {}
