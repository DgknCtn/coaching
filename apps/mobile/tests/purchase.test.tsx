import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import Purchases from 'react-native-purchases'
import type { PurchaseState } from '@iz/shared/license-packages'

// SATIN ALMA (docs/mobil-ux-plan.md §9): fiyat mağazadan, yetki sunucudan.
const state = (over: Partial<PurchaseState> = {}): PurchaseState => ({
  plan: 'trial', studentLimit: 3, activeStudents: 2, trialEndsAt: '2027-01-05T00:00:00Z', licenseEndsAt: null, partnerDiscount: null, store: null, ...over,
})
let mockState: PurchaseState
let mockSync: { ok: boolean; data?: unknown; error?: string }
const mockApi = jest.fn(async (..._: unknown[]) => mockSync)
jest.mock('@/lib/api', () => ({ api: (...a: unknown[]) => mockApi(...a) }))
jest.mock('@/lib/remote-config', () => ({ usePurchaseKey: () => 'appl_test' }))
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }))
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: async () => ({ data: mockRaw(), error: null }),
    from: () => ({ select: async () => ({ data: [5, 10, 20].map(n => ({ student_limit: n, monthly_kurus: n * 100, yearly_kurus: n * 1000 })), error: null }) }),
  },
}))
const mockRaw = () => ({
  plan: mockState.plan, student_limit: mockState.studentLimit, active_students: mockState.activeStudents, trial_ends_at: mockState.trialEndsAt,
  license_ends_at: mockState.licenseEndsAt, partner_discount: null,
  store: mockState.store && { store: mockState.store.store, student_count: mockState.store.studentLimit, months: mockState.store.months, expires_at: mockState.store.expiresAt, will_renew: mockState.store.willRenew },
})
import { PlanScreen } from '@/features/purchase/plan-screen'

const P = Purchases as unknown as Record<'configure' | 'getProducts' | 'purchaseStoreProduct' | 'restorePurchases', jest.Mock>
const onActive = jest.fn()
const open = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
      <PlanScreen workspaceId="w1" onActive={onActive} />
    </QueryClientProvider>
  )

beforeEach(() => {
  jest.clearAllMocks()
  mockState = state()
  mockSync = { ok: true, data: { state: state({ plan: 'licensed', store: { store: 'app_store', studentLimit: 5, months: 12, expiresAt: '2028-01-01T00:00:00Z', willRenew: true } }) } }
  P.getProducts.mockImplementation(async (ids: string[]) => ids.map(id => ({ identifier: id, priceString: `fiyat:${id}`, price: 1 })))
  P.purchaseStoreProduct.mockResolvedValue({})
})

test('fiyat mağazadan gelir, yenileme koşulu ve yasal bağlantılar görünür', async () => {
  await open()
  expect(await screen.findByText('fiyat:iz_5_yillik')).toBeTruthy()
  expect(P.configure).toHaveBeenCalledWith(expect.objectContaining({ apiKey: 'appl_test', appUserID: 'w1' }))
  expect(screen.getByText(/kendiliğinden yenilenir/)).toBeTruthy()
  for (const name of ['Koşullar', 'Gizlilik']) expect(screen.getByRole('link', { name })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Satın alımı geri yükle' })).toBeTruthy()
})

test('satın alınca sunucu doğrular, sonra plan açılır', async () => {
  await open()
  await fireEvent.press(await screen.findByRole('button', { name: 'Devam et' }))
  await waitFor(() => expect(onActive).toHaveBeenCalled())
  expect(P.purchaseStoreProduct.mock.calls[0][0].identifier).toBe('iz_5_yillik')
  expect(mockApi).toHaveBeenCalledWith('/api/mobile/purchase', { body: { workspaceId: 'w1' }, auth: true })
})

test('sunucu doğrulayamazsa plan açılmış gibi davranmaz', async () => {
  mockSync = { ok: false, error: 'Satın almanız henüz doğrulanamadı.' }
  await open()
  await fireEvent.press(await screen.findByRole('button', { name: 'Devam et' }))
  expect(await screen.findByText(/henüz doğrulanamadı/)).toBeTruthy()
  expect(onActive).not.toHaveBeenCalled()
})

test('vazgeçmek hata değildir', async () => {
  P.purchaseStoreProduct.mockRejectedValue({ code: '1', userCancelled: true })
  await open()
  await fireEvent.press(await screen.findByRole('button', { name: 'Devam et' }))
  await waitFor(() => expect(P.purchaseStoreProduct).toHaveBeenCalled())
  expect(mockApi).not.toHaveBeenCalled()
  expect(screen.queryByText(/tamamlanamadı/)).toBeNull()
})

test('öğrencilerin sığmadığı paket seçilemez', async () => {
  mockState = state({ activeStudents: 7 })
  await open()
  await fireEvent.press(await screen.findByRole('button', { name: 'Devam et' }))
  await waitFor(() => expect(P.purchaseStoreProduct).toHaveBeenCalled())
  expect(P.purchaseStoreProduct.mock.calls[0][0].identifier).toBe('iz_10_yillik')
  expect(screen.getByRole('radio', { name: /5 öğrenciye kadar/ }).props.accessibilityState.disabled).toBe(true)
})

test('web planı süren öğretmene satış gösterilmez', async () => {
  mockState = state({ plan: 'licensed', studentLimit: 10, licenseEndsAt: '2099-01-01T00:00:00Z', trialEndsAt: null })
  await open()
  expect(await screen.findByText('Planınız sürüyor')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Devam et' })).toBeNull()
  expect(P.getProducts).not.toHaveBeenCalled()
})

test('mağaza ürünleri gelmezse tekrar denenir', async () => {
  P.getProducts.mockResolvedValue([])
  await open()
  expect(await screen.findByRole('button', { name: 'Yeniden dene' })).toBeTruthy()
})
