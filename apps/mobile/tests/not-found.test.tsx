import { fireEvent, render, screen } from '@testing-library/react-native'

const mockReplace = jest.fn()
jest.mock('expo-router', () => ({ router: { replace: (to: string) => mockReplace(to) } }))
let mockState: unknown
jest.mock('@/auth/session', () => ({ useAuth: () => ({ state: mockState }) }))
let mockOnboarded = true
jest.mock('@/lib/onboarding', () => ({ useOnboarded: () => mockOnboarded }))
import NotFound from '@/app/+not-found'

// Eski ya da eksik bir bağlantı yönlendiricinin İngilizce sayfasını açıyordu
// ("Unmatched Route … Sitemap").
test('bilinmeyen bağlantı Türkçe söylenir ve rolün ilk sekmesine döner', async () => {
  mockState = { status: 'signedIn', access: { kind: 'ok', area: 'parent' } }
  await render(<NotFound />)
  expect(screen.getByText('Bu sayfa bulunamadı')).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: 'Ana sayfaya dön' }))
  expect(mockReplace).toHaveBeenCalledWith('/ozet')
})

// Yönlendirici, korumalı ekrana gitmeyi sessizce reddeder: düğme ölü kalıyordu
// (24 Aralık 2026, Android). Her durumda AÇIK olan ekrana gidilir.
test.each([
  ['tanıtımı görmüş, girişsiz', { status: 'signedOut' }, true, '/giris'],
  ['ilk açılış', { status: 'signedOut' }, false, '/'],
  ['iki aşamalı doğrulama bekliyor', { status: 'mfa' }, true, '/iki-asamali'],
  ['girişli ama paneli yok', { status: 'signedIn', access: { kind: 'none' } }, true, '/erisim'],
  ['yalnız yönetici', { status: 'signedIn', isAdmin: true, access: { kind: 'none' } }, true, '/yonetim/panel'],
])('%s: %#', async (_ad, state, onboarded, to) => {
  mockState = state
  mockOnboarded = onboarded
  await render(<NotFound />)
  await fireEvent.press(screen.getByRole('button', { name: 'Ana sayfaya dön' }))
  expect(mockReplace).toHaveBeenLastCalledWith(to)
})
