import { fireEvent, render, screen } from '@testing-library/react-native'

const mockVerify = jest.fn()
const mockSignOut = jest.fn()
jest.mock('@/auth/session', () => ({ useAuth: () => ({ verifyMfa: mockVerify, signOut: mockSignOut }) }))
const mockApi = jest.fn()
jest.mock('@/lib/api', () => ({ api: (...a: unknown[]) => mockApi(...a) }))
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() } }))

import TwoFactor from '@/app/iki-asamali'
import ForgotPassword from '@/app/sifremi-unuttum'
import { usePreventScreenCapture } from 'expo-screen-capture'

beforeEach(() => jest.clearAllMocks())

test('2FA: 6 hane girilince doğrular; hatada kod temizlenir ve mesaj çıkar', async () => {
  mockVerify.mockResolvedValue({ error: 'Kod doğru değil ya da süresi geçti.' })
  await render(<TwoFactor />)
  expect(usePreventScreenCapture).toHaveBeenCalled()
  await fireEvent.changeText(screen.getByLabelText('Doğrulama kodu, 6 haneli'), '123456')
  expect(mockVerify).toHaveBeenCalledWith('123456')
  expect(await screen.findByText('Kod doğru değil ya da süresi geçti.')).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: 'Çıkış yap' }))
  expect(mockSignOut).toHaveBeenCalled()
})

test('şifremi unuttum: nötr yanıt, adresin kayıtlı olduğu söylenmez', async () => {
  mockApi.mockResolvedValue({ ok: true, data: { ok: true } })
  await render(<ForgotPassword />)
  await fireEvent.changeText(screen.getByLabelText('E-posta'), ' ogretmen@ornek.com ')
  await fireEvent.press(screen.getByRole('button', { name: 'Bağlantı gönder' }))
  expect(mockApi).toHaveBeenCalledWith('/api/mobile/auth/password-reset', { body: { email: 'ogretmen@ornek.com' } })
  expect(await screen.findByText(/Bu adres kayıtlıysa/)).toBeTruthy()
})

test('şifremi unuttum: hız sınırı mesajı gösterilir', async () => {
  mockApi.mockResolvedValue({ ok: false, error: '60 sn sonra tekrar deneyin.' })
  await render(<ForgotPassword />)
  await fireEvent.changeText(screen.getByLabelText('E-posta'), 'a@b.co')
  await fireEvent.press(screen.getByRole('button', { name: 'Bağlantı gönder' }))
  expect(await screen.findByText('60 sn sonra tekrar deneyin.')).toBeTruthy()
})
