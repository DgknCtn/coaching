import { act, fireEvent, render, screen } from '@testing-library/react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as StoreReview from 'expo-store-review'
import { marketingEventSchema } from '../../web/lib/marketing/events'

const mockApi = jest.fn(async (_path: string, _options: { body: unknown }) => ({ ok: true }))
jest.mock('@/lib/api', () => ({ api: (p: string, o: { body: unknown }) => mockApi(p, o) }))
jest.mock('@/lib/onboarding', () => ({
  useOnboardingRole: () => 'parent',
  onboarding: { complete: jest.fn() },
}))
import Demo from '@/app/(onboarding)/tanitim'
import { askForReview, countApproval } from '@/lib/store-review'

const g = globalThis as { __DEV__?: boolean }
beforeEach(async () => {
  jest.clearAllMocks()
  await AsyncStorage.clear()
  g.__DEV__ = false
})
afterEach(() => {
  g.__DEV__ = true
})

// Kimliksiz sayaç (mobil-ux-plan §13): sunucunun beyaz listesinden geçen kısa ad.
test('deneme: başladı ve geçti sayılır, kimlik gitmez', async () => {
  await render(<Demo />)
  await fireEvent.press(screen.getByRole('button', { name: 'Geç' }))
  const bodies = mockApi.mock.calls.map(c => c[1].body)
  expect(bodies).toEqual([
    { event: 'feature_cta_click', cta: 'mobil-parent-basla' },
    { event: 'feature_cta_click', cta: 'mobil-parent-gec' },
  ])
  for (const b of bodies) expect(marketingEventSchema.safeParse(b).success).toBe(true)
  expect(mockApi.mock.calls[0][0]).toBe('/api/m')
})

test('geliştirme derlemesi sayaca yazmaz', async () => {
  g.__DEV__ = true
  await render(<Demo />)
  expect(mockApi).not.toHaveBeenCalled()
})

// Değerlendirme isteği (§12): 10. onaydan sonra, cihaz başına bir kez.
test('öğretmene 10. onayda bir kez sorulur', async () => {
  for (let i = 0; i < 9; i++) await act(() => countApproval())
  expect(StoreReview.requestReview).not.toHaveBeenCalled()
  await act(() => countApproval())
  await act(() => countApproval())
  await act(() => askForReview())
  expect(StoreReview.requestReview).toHaveBeenCalledTimes(1)
})

test('mağaza penceresi yoksa istek harcanmaz', async () => {
  jest.mocked(StoreReview.hasAction).mockResolvedValueOnce(false)
  await askForReview()
  expect(StoreReview.requestReview).not.toHaveBeenCalled()
  await askForReview()
  expect(StoreReview.requestReview).toHaveBeenCalledTimes(1)
})
