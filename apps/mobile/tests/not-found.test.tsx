import { fireEvent, render, screen } from '@testing-library/react-native'

const mockReplace = jest.fn()
jest.mock('expo-router', () => ({ router: { replace: (to: string) => mockReplace(to) } }))
let mockState: unknown
jest.mock('@/auth/session', () => ({ useAuth: () => ({ state: mockState }) }))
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

test('giriş yapılmamışsa başlangıca döner', async () => {
  mockState = { status: 'signedOut' }
  await render(<NotFound />)
  await fireEvent.press(screen.getByRole('button', { name: 'Ana sayfaya dön' }))
  expect(mockReplace).toHaveBeenLastCalledWith('/')
})
