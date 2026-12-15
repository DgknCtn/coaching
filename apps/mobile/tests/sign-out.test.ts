// Çıkış dayanıklı: ağ yokken push anahtarı ya da çıkış kaydı düşse de bu
// cihazın oturumu kapanır, alan tercihi ve hareketsizlik damgası silinir.
const mockUnregister = jest.fn()
const mockApi = jest.fn()
const mockSupabaseSignOut = jest.fn(async (_options?: unknown) => ({ error: null }))
const mockSetWorkspace = jest.fn(async (_id?: unknown) => {})
const mockClearActivity = jest.fn(async () => {})

jest.mock('@/lib/push', () => ({ unregisterPush: () => mockUnregister(), registerPushIfPermitted: jest.fn() }))
jest.mock('@/lib/api', () => ({ api: (...a: unknown[]) => mockApi(...a) }))
jest.mock('@/lib/supabase', () => ({ supabase: { auth: { signOut: (o: unknown) => mockSupabaseSignOut(o) } } }))
jest.mock('@/lib/prefs', () => ({ prefs: { setActiveWorkspace: (id: unknown) => mockSetWorkspace(id) } }))
jest.mock('@/lib/query', () => ({ clearQueryCache: jest.fn() }))
jest.mock('@/lib/inactivity', () => ({
  ...jest.requireActual('@/lib/inactivity'),
  clearActivity: () => mockClearActivity(),
}))
import { performSignOut } from '@/auth/session'

beforeEach(() => jest.clearAllMocks())

test('her şey yolundayken sırayla: push, çıkış kaydı, yerel oturum, tercihler', async () => {
  mockUnregister.mockResolvedValue(undefined)
  mockApi.mockResolvedValue({ ok: true })
  await performSignOut()
  expect(mockApi).toHaveBeenCalledWith('/api/mobile/auth/logout', expect.objectContaining({ method: 'POST' }))
  expect(mockSupabaseSignOut).toHaveBeenCalledWith({ scope: 'local' })
  expect(mockSetWorkspace).toHaveBeenCalledWith(null)
  expect(mockClearActivity).toHaveBeenCalled()
})

test('ağ yokken push ve çıkış kaydı düşse de yerel oturum kapanır', async () => {
  mockUnregister.mockRejectedValue(new Error('ağ yok'))
  mockApi.mockRejectedValue(new Error('ağ yok'))
  await expect(performSignOut()).resolves.toBeUndefined()
  expect(mockSupabaseSignOut).toHaveBeenCalledWith({ scope: 'local' })
  expect(mockSetWorkspace).toHaveBeenCalledWith(null)
  expect(mockClearActivity).toHaveBeenCalled()
})
