import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mobilePurchaseKeys } from '@/lib/mobile-config'

vi.mock('server-only', () => ({}))
const syncEvent = vi.hoisted(() => vi.fn(async () => [] as string[]))
vi.mock('@/lib/billing/revenuecat', async original => ({ ...(await original<object>()), syncEvent }))
import { POST } from '@/app/api/billing/revenuecat/route'

const body = '{"event":{"type":"RENEWAL"}}'
const send = (secret: string) => {
  const t = Math.floor(Date.now() / 1000)
  const v1 = createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')
  return POST(new Request('https://x.test', { method: 'POST', body, headers: { 'x-revenuecat-webhook-signature': `t=${t},v1=${v1}` } }))
}

describe('POST /api/billing/revenuecat', () => {
  beforeEach(() => {
    vi.stubEnv('REVENUECAT_WEBHOOK_SECRET', 'dogru')
    vi.stubEnv('REVENUECAT_SECRET_KEY', 'k')
    syncEvent.mockReset().mockResolvedValue([])
  })
  afterEach(() => vi.unstubAllEnvs())

  it('kurulmamışsa 404, imza yanlışsa 401; ikisinde de iş yapılmaz', async () => {
    expect((await send('yanlis')).status).toBe(401)
    vi.stubEnv('REVENUECAT_WEBHOOK_SECRET', '')
    expect((await send('dogru')).status).toBe(404)
    expect(syncEvent).not.toHaveBeenCalled()
  })
  it('işlenince 200; hata olursa 500 ki yeniden denensin', async () => {
    expect((await send('dogru')).status).toBe(200)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    syncEvent.mockResolvedValue(['olmadı'])
    expect((await send('dogru')).status).toBe(500)
  })
})

describe('uygulamaya giden mağaza anahtarı', () => {
  const env = { REVENUECAT_SECRET_KEY: 's', REVENUECAT_WEBHOOK_SECRET: 'w', REVENUECAT_IOS_KEY: 'appl_a', REVENUECAT_ANDROID_KEY: 'goog_b' } as unknown as NodeJS.ProcessEnv
  it('sunucu eşitlemesi kurulmadan satış açılmaz', () => {
    expect(mobilePurchaseKeys(env)).toEqual({ ios: 'appl_a', android: 'goog_b' })
    expect(mobilePurchaseKeys({ ...env, REVENUECAT_SECRET_KEY: '' })).toEqual({ ios: null, android: null })
    expect(mobilePurchaseKeys({ ...env, REVENUECAT_WEBHOOK_SECRET: '' })).toEqual({ ios: null, android: null })
  })
  it('yanlışlıkla konan gizli anahtar dışarı verilmez', () => {
    expect(mobilePurchaseKeys({ ...env, REVENUECAT_IOS_KEY: 'sk_gizli' }).ios).toBeNull()
  })
})
