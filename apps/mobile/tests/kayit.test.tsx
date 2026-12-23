import { fireEvent, render, screen } from '@testing-library/react-native'

// HESAP AÇ (docs/mobil-ux-plan.md §5.3): tek ekran, tek düğme. Bağlantısı
// yalnız sunucu kayda izin veriyorsa görünür (config.signup, U6'ya kadar kapalı).
let mockResult: { error?: string; needsVerification?: boolean }
const mockSignUp = jest.fn(async (..._: unknown[]) => mockResult)
let mockOpen = false
jest.mock('@/auth/session', () => ({ useAuth: () => ({ signUp: mockSignUp, signIn: jest.fn() }) }))
jest.mock('@/lib/remote-config', () => ({ useSignupOpen: () => mockOpen }))
jest.mock('@/lib/onboarding', () => ({ useOnboardingRole: () => 'teacher' }))
jest.mock('expo-screen-capture', () => ({ usePreventScreenCapture: jest.fn() }))
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }))
import Login from '@/app/giris'
import SignUp from '@/app/kayit'

beforeEach(() => {
  mockResult = {}
  jest.clearAllMocks()
})

async function fill() {
  await render(<SignUp />)
  await fireEvent.changeText(screen.getByLabelText('Adınız soyadınız'), 'Deneme Öğretmen')
  await fireEvent.changeText(screen.getByLabelText('E-posta'), 'deneme@ornek.test')
  await fireEvent.changeText(screen.getByLabelText('Şifre'), 'Deneme-Sifre-1')
  await fireEvent.press(screen.getByRole('button', { name: 'Hesap aç' }))
}

test('ad, e-posta ve şifre ile açılır', async () => {
  await fill()
  expect(mockSignUp).toHaveBeenCalledWith({ fullName: 'Deneme Öğretmen', email: 'deneme@ornek.test', password: 'Deneme-Sifre-1' })
})

test('hata formda kalır, doğrulama gerekiyorsa ne yapılacağı söylenir', async () => {
  mockResult = { error: 'Bu e-posta kullanılıyor.' }
  await fill()
  expect(await screen.findByText('Bu e-posta kullanılıyor.')).toBeTruthy()
  mockResult = { needsVerification: true }
  await fireEvent.press(screen.getByRole('button', { name: 'Hesap aç' }))
  expect(await screen.findByText('E-postanızı doğrulayın')).toBeTruthy()
})

test('giriş ekranındaki bağlantı yalnız kayıt açıksa görünür', async () => {
  const view = await render(<Login />)
  expect(screen.queryByText(/hesap aç/i)).toBeNull()
  mockOpen = true
  await view.rerender(<Login />)
  expect(screen.getByRole('button', { name: 'Hesabınız yok mu? Hesap açın' })).toBeTruthy()
})
