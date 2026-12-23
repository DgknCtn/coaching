import { beforeEach, describe, expect, it, vi } from 'vitest'

// ÖĞRETMEN KAYDI: web formu ile mobil uç aynı çekirdekten geçer. Mobil uç
// uygulama içi satın alma bitene kadar KAPALI (docs/mobil-ux-plan.md §11, U5).

vi.mock('server-only', () => ({}))
const limit = vi.fn()
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: (...a: unknown[]) => limit(...a), rateLimitMessage: () => 'Çok fazla deneme.' }))
const audit = vi.fn()
vi.mock('@/lib/auth-audit', () => ({ logAuthEvent: (...a: unknown[]) => audit(...a), resolveProfileIdByEmail: async () => 'p1' }))
vi.mock('@/lib/auth/login-core', () => ({ unifiedLogin: vi.fn(), pinResetRequest: vi.fn(), passwordResetRequest: vi.fn() }))

const db = { auth: { signUp: vi.fn() }, rpc: vi.fn() }
const ephemeral = vi.fn(() => db)
vi.mock('@/lib/mobile-api', async original => ({ ...(await original<object>()), ephemeralClient: () => ephemeral() }))

const input = { fullName: 'Deneme Öğretmen', email: 'deneme@ornek.test', password: 'Deneme-Sifre-1' }
const session = { access_token: 'a', refresh_token: 'r', expires_at: 1 }

beforeEach(() => {
  vi.clearAllMocks()
  vi.resetModules()
  vi.unstubAllEnvs()
  limit.mockResolvedValue({ allowed: true })
  db.auth.signUp.mockResolvedValue({ data: { user: { id: 'u1' }, session }, error: null })
  db.rpc.mockResolvedValue({ error: null })
})

describe('registerTeacher', () => {
  const run = async (over: object = {}) => {
    const { registerTeacher } = await import('@/lib/auth/register-core')
    return registerTeacher(db as never, { ...input, ...over }, { partnerCode: null, source: null })
  }

  it('hesabı ve çalışma alanını açar, oturumu döndürür', async () => {
    expect(await run()).toEqual({ ok: true, session })
    expect(db.auth.signUp.mock.calls[0][0].options.data.signup_intent).toBe('teacher')
    expect(db.rpc).toHaveBeenCalledWith('create_teacher_workspace', expect.objectContaining({ p_auth_user_id: 'u1' }))
    expect(audit).toHaveBeenCalledTimes(1)
  })

  it('e-posta doğrulaması açıksa çalışma alanı kurmaz', async () => {
    db.auth.signUp.mockResolvedValue({ data: { user: { id: 'u1' }, session: null }, error: null })
    expect(await run()).toEqual({ ok: true, needsVerification: true, email: input.email })
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it('hız sınırında hesap açmaz', async () => {
    limit.mockResolvedValue({ allowed: false, retryAfterSeconds: 60 })
    expect(await run()).toEqual({ ok: false, error: 'Çok fazla deneme.' })
    expect(db.auth.signUp).not.toHaveBeenCalled()
  })

  it('geçersiz e-postayı sunucuya göndermez', async () => {
    expect((await run({ email: 'yanlis' })).ok).toBe(false)
    expect(limit).not.toHaveBeenCalled()
  })
})

describe('POST /api/mobile/auth/register', () => {
  const call = async () => {
    const { POST } = await import('@/app/api/mobile/auth/register/route')
    return POST(new Request('http://localhost/api/mobile/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) }))
  }

  it('bayrak kapalıyken yok gibi davranır', async () => {
    expect((await call()).status).toBe(404)
    expect(ephemeral).not.toHaveBeenCalled()
    const { GET } = await import('@/app/api/mobile/config/route')
    expect(await (await GET()).json()).toMatchObject({ signup: false })
  })

  it('bayrak açıkken cihaza yalnız belirteçler döner', async () => {
    vi.stubEnv('MOBILE_SIGNUP', '1')
    const res = await call()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ session })
    const { GET } = await import('@/app/api/mobile/config/route')
    expect(await (await GET()).json()).toMatchObject({ signup: true })
  })
})
