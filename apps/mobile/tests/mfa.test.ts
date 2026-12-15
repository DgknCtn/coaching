// 2FA kuralı web /iki-asamali ile aynı: doğrulayıcısı olan ve aal1'de kalan
// oturum panele geçmez.
const mockAal = jest.fn()
const mockFactors = jest.fn()
jest.mock('@/lib/supabase', () => ({
  supabase: { auth: { mfa: { getAuthenticatorAssuranceLevel: () => mockAal(), listFactors: () => mockFactors() } } },
}))
jest.mock('@/lib/push', () => ({ unregisterPush: jest.fn(), registerPushIfPermitted: jest.fn() }))
jest.mock('@/lib/api', () => ({ api: jest.fn() }))
jest.mock('@/lib/query', () => ({ clearQueryCache: jest.fn() }))

import { pendingMfaFactor } from '@/auth/session'

const verified = { data: { totp: [{ id: 'f-1', status: 'verified' }] }, error: null }

test('aal1 → aal2 ve doğrulanmış TOTP: kod istenir', async () => {
  mockAal.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal2' }, error: null })
  mockFactors.mockResolvedValue(verified)
  expect(await pendingMfaFactor()).toBe('f-1')
})

test('zaten aal2 ya da doğrulayıcı yoksa istenmez', async () => {
  mockAal.mockResolvedValue({ data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null })
  expect(await pendingMfaFactor()).toBeNull()
  mockAal.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null })
  expect(await pendingMfaFactor()).toBeNull()
  mockAal.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal2' }, error: null })
  mockFactors.mockResolvedValue({ data: { totp: [{ id: 'f-2', status: 'unverified' }] }, error: null })
  expect(await pendingMfaFactor()).toBeNull()
})

test('ağ hatası "2FA yok" sayılmaz, yükseltilir', async () => {
  mockAal.mockResolvedValue({ data: null, error: new Error('ağ') })
  await expect(pendingMfaFactor()).rejects.toThrow('ağ')
})
