import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

// GOOGLE TAKVİM MOBİL AKIŞI (docs/mobile-plan.md §3.7): bilet ve sonuç
// sunucu anahtarıyla şifreli, süreli ve kullanıcıya bağlı. Ele geçirilen
// sonuç başka kullanıcı ya da alana bağlanamaz.

const U = '11111111-1111-4111-8111-111111111111'
const W = '22222222-2222-4222-8222-222222222222'

describe('takvim bileti ve sonucu', () => {
  beforeEach(() => vi.stubEnv('CALENDAR_TOKEN_KEY', 'a'.repeat(64)))
  afterEach(() => vi.unstubAllEnvs())

  it('bilet 5 dakika geçerli; türü karıştırılamaz', async () => {
    const core = await import('@/lib/calendar/core')
    const now = 1_000_000
    const t = core.issueCalendarTicket(U, W, now)
    expect(core.readCalendarTicket(t, now + 60_000)).toEqual({ userId: U, workspaceId: W })
    expect(core.readCalendarTicket(t, now + 6 * 60_000)).toBeNull()
    expect(core.readCalendarTicket('v1:bozuk:veri:x')).toBeNull()
    // Bilet sonuç yerine kullanılamaz.
    expect(core.openCalendarResult(t, { userId: U, workspaceId: W }, now)).toBeNull()
  })

  it('sonuç yalnız aynı kullanıcı ve alanda açılır', async () => {
    const core = await import('@/lib/calendar/core')
    const now = 1_000_000
    const blob = core.sealCalendarResult({ userId: U, workspaceId: W, email: 'a@b.c', refreshToken: '1//google-refresh-token' }, now)
    expect(blob).not.toContain('google-refresh-token')
    expect(core.openCalendarResult(blob, { userId: U, workspaceId: W }, now)).toEqual({ email: 'a@b.c', refreshToken: '1//google-refresh-token' })
    expect(core.openCalendarResult(blob, { userId: W, workspaceId: W }, now)).toBeNull()
    expect(core.openCalendarResult(blob, { userId: U, workspaceId: U }, now)).toBeNull()
    expect(core.openCalendarResult(blob, { userId: U, workspaceId: W }, now + 11 * 60_000)).toBeNull()
    // Sonuç bilet yerine kullanılamaz.
    expect(core.readCalendarTicket(blob, now)).toBeNull()
  })
})
