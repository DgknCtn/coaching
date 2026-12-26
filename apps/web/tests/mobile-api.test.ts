import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// MOBİL API UÇLARI (/api/mobile/*, docs/mobile-plan.md §3.4).
//
// Sözleşme: tarayıcı çağrısı reddedilir; gövde sınırlı ve doğrulanır;
// giriş web ile aynı çekirdekten geçer ve cihaza yalnız belirteçler döner;
// oturum gerektiren uç Bearer olmadan 401 verir; hiçbir uç servis
// istemcisini doğrudan kullanmaz.

vi.mock('server-only', () => ({}))

const unifiedLogin = vi.fn()
const pinResetRequest = vi.fn()
const passwordResetRequest = vi.fn()
vi.mock('@/lib/auth/login-core', () => ({
  unifiedLogin: (...a: unknown[]) => unifiedLogin(...a),
  pinResetRequest: (...a: unknown[]) => pinResetRequest(...a),
  passwordResetRequest: (...a: unknown[]) => passwordResetRequest(...a),
}))
vi.mock('@/lib/auth-audit', () => ({ logAuthEvent: vi.fn() }))
const issueStudentLogin = vi.fn()
vi.mock('@/lib/member-logins-core', () => ({
  issueStudentLogin: (...a: unknown[]) => issueStudentLogin(...a),
  memberLogins: vi.fn(),
}))
vi.mock('@/lib/invites-core', () => ({ createInvite: vi.fn(), revokeInvite: vi.fn() }))

const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://localhost${url}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })

beforeEach(() => {
  // Uçlar geçici Supabase istemcisi kurar; test gerçek projeye bağlanmaz
  // ve ortamdaki .env.local'e bağlı kalmaz (CI'da yok).
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test.supabase.co')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'test-anon-key')
  unifiedLogin.mockReset()
  pinResetRequest.mockReset()
  passwordResetRequest.mockReset()
})

describe('POST /api/mobile/auth/login', () => {
  it('tarayıcıdan gelen isteği reddeder, çekirdeği çağırmaz', async () => {
    const { POST } = await import('@/app/api/mobile/auth/login/route')
    const res = await POST(post('/api/mobile/auth/login', { identifier: 'a', secret: 'b' }, { origin: 'https://evil.example' }))
    expect(res.status).toBe(403)
    expect(unifiedLogin).not.toHaveBeenCalled()
  })

  it('bozuk ve büyük gövdeyi reddeder', async () => {
    const { POST } = await import('@/app/api/mobile/auth/login/route')
    expect((await POST(post('/api/mobile/auth/login', '{bozuk'))).status).toBe(400)
    expect((await POST(post('/api/mobile/auth/login', { identifier: 'x'.repeat(5000), secret: '1' }))).status).toBe(413)
    expect((await POST(post('/api/mobile/auth/login', { identifier: 1 }))).status).toBe(400)
    expect(unifiedLogin).not.toHaveBeenCalled()
  })

  it('çekirdeğin hata mesajını aynen iletir', async () => {
    unifiedLogin.mockResolvedValue({ ok: false, error: 'Kullanıcı adı ya da PIN hatalı.' })
    const { POST } = await import('@/app/api/mobile/auth/login/route')
    const res = await POST(post('/api/mobile/auth/login', { identifier: 'ali', secret: '123456' }))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Kullanıcı adı ya da PIN hatalı.' })
  })

  it('başarıda yalnız belirteçleri döner (kullanıcı nesnesi yok)', async () => {
    unifiedLogin.mockResolvedValue({
      ok: true,
      method: 'pin',
      session: { access_token: 'a'.repeat(30), refresh_token: 'r', expires_at: 1, user: { email: 'gizli@x' } },
    })
    const { POST } = await import('@/app/api/mobile/auth/login/route')
    const res = await POST(post('/api/mobile/auth/login', { identifier: 'ali', secret: '123456' }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toEqual({ session: { access_token: 'a'.repeat(30), refresh_token: 'r', expires_at: 1 }, method: 'pin' })
    expect(JSON.stringify(body)).not.toContain('gizli@x')
    expect(res.headers.get('cache-control')).toBe('no-store')
  })
})

describe('POST /api/mobile/auth/pin-reset', () => {
  it('çekirdeğe gider ve nötr yanıt verir', async () => {
    pinResetRequest.mockResolvedValue({ ok: true })
    const { POST } = await import('@/app/api/mobile/auth/pin-reset/route')
    const res = await POST(post('/api/mobile/auth/pin-reset', { username: 'ali' }))
    expect(await res.json()).toEqual({ ok: true })
  })
})

describe('POST /api/mobile/auth/password-reset', () => {
  it('çekirdeğe gider, nötr yanıt verir; hız sınırında hata', async () => {
    const { POST } = await import('@/app/api/mobile/auth/password-reset/route')
    passwordResetRequest.mockResolvedValue({ ok: true })
    const res = await POST(post('/api/mobile/auth/password-reset', { email: 'ogretmen@ornek.com' }))
    expect(await res.json()).toEqual({ ok: true })
    expect(passwordResetRequest.mock.calls[0][1]).toBe('ogretmen@ornek.com')
    passwordResetRequest.mockResolvedValue({ ok: false, error: 'Çok fazla deneme.' })
    expect((await POST(post('/api/mobile/auth/password-reset', { email: 'x@y.z' }))).status).toBe(400)
  })
  it('çok uzun gövde reddedilir', async () => {
    const { POST } = await import('@/app/api/mobile/auth/password-reset/route')
    expect((await POST(post('/api/mobile/auth/password-reset', { email: 'a'.repeat(400) }))).status).toBe(400)
    expect(passwordResetRequest).not.toHaveBeenCalled()
  })
})

describe('POST /api/mobile/auth/logout', () => {
  it('Bearer olmadan 401', async () => {
    const { POST } = await import('@/app/api/mobile/auth/logout/route')
    expect((await POST(post('/api/mobile/auth/logout', {}))).status).toBe(401)
    expect((await POST(post('/api/mobile/auth/logout', {}, { authorization: 'Bearer kisa' }))).status).toBe(401)
  })
})

describe('GET /api/mobile/config', () => {
  it('yalnız sürüm bilgisi, kişisel veri yok', async () => {
    const { GET } = await import('@/app/api/mobile/config/route')
    const body = await GET().json()
    expect(Object.keys(body).sort()).toEqual(['maintenance', 'minVersion', 'purchase', 'signup', 'storeUrl'])
  })
})

describe('mobil uçların statik kuralları', () => {
  const dir = join(process.cwd(), 'app/api/mobile')
  const routes = (d: string): string[] =>
    readdirSync(d, { withFileTypes: true }).flatMap(e =>
      e.isDirectory() ? routes(join(d, e.name)) : e.name === 'route.ts' ? [join(d, e.name)] : []
    )
  const all = routes(dir)

  it('POST uçlarının hepsi tarayıcıyı reddediyor', () => {
    const post = all.filter(f => /export async function POST/.test(readFileSync(f, 'utf8')))
    expect(post.length).toBeGreaterThan(2)
    for (const f of post) expect(readFileSync(f, 'utf8'), f).toMatch(/rejectBrowser\(request\)/)
  })

  it('hiçbir uç servis istemcisini doğrudan kullanmıyor', () => {
    for (const f of all) expect(readFileSync(f, 'utf8'), f).not.toMatch(/createServiceClient|supabase\/service/)
  })

  // Mobil ve web girişi AYNI çekirdekten geçer: PIN/şifre hız sınırı, kilit
  // ve hata mesajları iki yüzde birebir aynı kalır (Faz B1).
  it('mobil ve web girişi aynı çekirdeği ve hız sınırını kullanıyor', () => {
    const core = /import \{[^}]*unifiedLogin[^}]*\} from '@\/lib\/auth\/login-core'/
    expect(readFileSync(join(dir, 'auth/login/route.ts'), 'utf8')).toMatch(core)
    expect(readFileSync(join(process.cwd(), 'app/(auth)/actions.ts'), 'utf8')).toMatch(core)
    expect(readFileSync(join(process.cwd(), 'lib/auth/login-core.ts'), 'utf8')).toMatch(/checkRateLimit\('login'/)
  })
})

describe('POST /api/mobile/member-logins', () => {
  const WS = '11111111-1111-4111-8111-111111111111'
  const ST = '22222222-2222-4222-8222-222222222222'
  it('tarayıcı isteği 403, bozuk işlem 400', async () => {
    const { POST } = await import('@/app/api/mobile/member-logins/route')
    expect((await POST(post('/api/mobile/member-logins', { op: 'list', workspaceId: WS, studentId: ST }, { origin: 'https://x.example' }))).status).toBe(403)
    expect((await POST(post('/api/mobile/member-logins', { op: 'hepsini-sil', workspaceId: WS }))).status).toBe(400)
  })
  it('öğretmen olmayan (Bearer yok) hiçbir işlem yapamaz; PIN üretilmez', async () => {
    const { POST } = await import('@/app/api/mobile/member-logins/route')
    const res = await POST(post('/api/mobile/member-logins', { op: 'issueStudent', workspaceId: WS, studentId: ST }))
    expect(res.status).toBe(403)
    expect(issueStudentLogin).not.toHaveBeenCalled()
  })
})
