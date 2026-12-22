import { createServer, get, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { createTransport, flush, type ErrorEvent } from '@sentry/nextjs'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// SENTRY'YE GERÇEKTE NE GİDİYOR? (K-12)
//
// SDK gerçek, yalnız taşıyıcı sahte: süzgecin tek başına doğru olması
// yetmez, SDK'nın kendiliğinden eklediği bir alan da zarfa girebilir. Bu
// yüzden iddia, tele çıkacak metnin tamamı üzerinde kurulur.

const SECRETS = [
  'gizli@okul.com',
  'Ayşe Yılmaz',
  '6a16d3e3-516b-4510-a61d-cb547415cd6c',
  'gizli-oturum',
  'gizli-anahtar',
  'gizli-kod',
  'gizli-satir',
  '88.230.1.2',
]
const HEADERS = {
  cookie: 'sb-oturum=gizli-oturum',
  authorization: 'Bearer gizli-anahtar',
  'x-forwarded-for': '88.230.1.2',
  'user-agent': 'DenemeTarayici/1.0',
}

const envelopes: string[] = []
const upstreamHeaders: string[] = []
const servers: Server[] = []
let app = ''
let upstream = ''
let releaseSlow = () => {}

const events = () => envelopes.map(e => JSON.parse(e.split('\n')[2]) as ErrorEvent)

async function listen(handler: Parameters<typeof createServer>[1]) {
  const server = createServer(handler)
  servers.push(server)
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}

beforeAll(async () => {
  vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@sentry.test/1')
  vi.stubEnv('NEXT_RUNTIME', 'nodejs')
  vi.spyOn(console, 'error').mockImplementation(() => {})

  const { sentryOptions } = await import('@/lib/sentry/options')
  Object.assign(sentryOptions, {
    // Canlıda derleme ekliyor. Sürüm yoksa SDK oturum sayımını zaten atar ve
    // aşağıdaki "yalnız hata gider" sınaması boşa geçerdi.
    release: 'deneme',
    transport: () =>
      createTransport({ recordDroppedEvent() {} }, async ({ body }) => {
        envelopes.push(typeof body === 'string' ? body : new TextDecoder().decode(body))
        return { statusCode: 200 }
      }),
  })
  const { register, onRequestError } = await import('@/instrumentation')
  await register()

  const { reportError } = await import('@/lib/observability')
  const slowMayFinish = new Promise<void>(resolve => (releaseSlow = resolve))
  upstream = await listen((req, res) => {
    upstreamHeaders.push(...Object.keys(req.headers))
    res.end('ok')
  })
  app = await listen(async (req, res) => {
    const path = req.url!
    await fetch(`${upstream}/fetch`)
    await new Promise(resolve => get(`${upstream}/http`, r => r.resume().on('end', resolve)))
    if (path.startsWith('/yakalanmamis')) {
      await onRequestError(
        new Error('gizli@okul.com 6a16d3e3-516b-4510-a61d-cb547415cd6c'),
        { path, method: 'POST', headers: HEADERS },
        { routerKind: 'App Router', routePath: '/yakalanmamis', routeType: 'action' }
      )
    } else {
      // Yavaş istek, araya giren hızlısı hata verdikten sonra hata verir.
      if (path.startsWith('/yavas')) await slowMayFinish
      reportError(
        // SDK art arda gelen aynı hatayı bir kez gönderir; iletiler yol adıyla ayrışıyor.
        { message: `duplicate key value violates unique constraint "${path.slice(1)}"`, details: 'Key (email)=(gizli-satir)' },
        { source: 'deneme', scope: 'ai', message: 'Ayşe Yılmaz', expected: path.startsWith('/olagan') }
      )
      if (path.startsWith('/hizli')) releaseSlow()
    }
    res.end('tamam')
  })
})

beforeEach(() => void envelopes.splice(0))
afterAll(() => {
  for (const server of servers) server.close()
  vi.unstubAllEnvs()
})

async function call(...paths: string[]) {
  await Promise.all(paths.map(path => fetch(app + path, { method: 'POST', headers: HEADERS, body: 'Ayşe Yılmaz' }).then(r => r.text())))
  // reportError SDK'yı import() ile alıyor; kayıt ondan sonra kuyruğa girer.
  await vi.dynamicImportSettled()
  await flush(1000)
}

describe('sunucu hata kaydı', () => {
  it('yakalanmamış hata gider; kişisel veri, sorgu, çerez ve IP gitmez', async () => {
    await call('/yakalanmamis/invite/gizli-kod?eposta=gizli@okul.com')
    expect(envelopes).toHaveLength(1)
    for (const secret of SECRETS) expect(envelopes[0]).not.toContain(secret)

    const [event] = events()
    expect(event.exception?.values?.[0].value).toBe('[e-posta] [id]')
    expect(event.request).toEqual({
      url: `${app}/yakalanmamis/invite/[kod]`,
      method: 'POST',
      headers: { 'User-Agent': 'DenemeTarayici/1.0' },
    })
    for (const field of ['extra', 'modules', 'server_name']) expect(event).not.toHaveProperty(field)
    // Boş konum gönderilmezse Sentry IP'den şehir türetiyor.
    expect(event.user).toEqual({ geo: {} })
  })

  it('bildirilen hatanın satır verisi ve serbest açıklaması gitmez', async () => {
    await call('/bildirilen')
    expect(envelopes).toHaveLength(1)
    for (const secret of SECRETS) expect(envelopes[0]).not.toContain(secret)
    expect(events()[0].tags).toEqual({ source: 'deneme', scope: 'ai' })
  })

  it('olağan durum gönderilmez', async () => {
    await call('/olagan')
    expect(envelopes).toEqual([])
  })

  it('aynı anda gelen isteklerin kayıtları karışmaz', async () => {
    await call('/yavas', '/hizli')
    // İki istek aynı modülü aynı anda import() ediyor; call() içindeki bekleme o
    // zaman ilkinde dönebiliyor. Bu yüzden iki kaydın kendisi beklenir.
    await vi.waitFor(() =>
      expect(events().map(e => e.request?.url).toSorted()).toEqual([`${app}/hizli`, `${app}/yavas`])
    )
    // SDK giden isteği ortak bağlantıyı açanın kaydına yazıyor: hiç yazılmasın.
    expect(events().every(e => !e.breadcrumbs?.length)).toBe(true)
  })

  it('yalnız hata gider: oturum sayımı yok, dış servislere izleme başlığı eklenmiyor', async () => {
    await call('/tek')
    expect(envelopes.map(e => JSON.parse(e.split('\n')[1]).type)).toEqual(['event'])
    expect(upstreamHeaders).toContain('host')
    for (const header of ['sentry-trace', 'baggage', 'traceparent']) expect(upstreamHeaders).not.toContain(header)
  })

  // Adı değişen modül izin listesinden sessizce düşer; SDK yükseltmesinde
  // burası kırılır. DistDirRewriteFrames yalnız `next build` çıktısında var.
  it('yalnız izin verilen modüller çalışıyor', async () => {
    await call('/moduller')
    // SpanStreaming derlemede çıkarılıyor (next.config.ts, excludeTracing).
    expect(events()[0].sdk?.integrations?.filter(name => name !== 'SpanStreaming').toSorted()).toEqual([
      'Context',
      'Dedupe',
      'EventFilters',
      'FunctionToString',
      'Http',
      'LinkedErrors',
      'OnUncaughtException',
      'OnUnhandledRejection',
      'RequestData',
    ])
  })
})
