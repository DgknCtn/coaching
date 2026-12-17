import { fireEvent, render, screen } from '@testing-library/react-native'

// TEK GİRİŞ SİSTEMİ: öğrenci/veli kullanıcı adı + PIN, öğretmen e-posta +
// şifre. İki yol aynı formda karışmaz; varsayılan tanıtımda seçilen rol.
let mockRole: 'teacher' | 'student' | 'parent' | null = null
const mockSignIn = jest.fn(async () => ({}))
jest.mock('@/lib/onboarding', () => ({ useOnboardingRole: () => mockRole }))
jest.mock('@/auth/session', () => ({ useAuth: () => ({ signIn: mockSignIn }) }))
jest.mock('@/lib/api', () => ({ api: jest.fn(async () => ({ ok: true, data: {} })) }))
jest.mock('expo-screen-capture', () => ({ usePreventScreenCapture: () => {} }))
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }))
import Login from '@/app/giris'

beforeEach(() => jest.clearAllMocks())

test('öğrenci (varsayılan): kullanıcı adı ve 6 haneli PIN; e-posta ve şifre yok', async () => {
  mockRole = 'student'
  await render(<Login />)
  const pin = screen.getByLabelText('PIN')
  expect(screen.getByLabelText('Kullanıcı adı')).toBeTruthy()
  expect(pin.props.keyboardType).toBe('number-pad')
  expect(pin.props.maxLength).toBe(6)
  expect(screen.queryByLabelText('E-posta')).toBeNull()
  expect(screen.queryByText('Şifremi unuttum')).toBeNull()
  expect(screen.getByText("PIN'imi unuttum")).toBeTruthy()

  await fireEvent.changeText(screen.getByLabelText('Kullanıcı adı'), 'ayse.y4821')
  await fireEvent.changeText(pin, '123456')
  await fireEvent.press(screen.getByRole('button', { name: 'Giriş yap' }))
  expect(mockSignIn).toHaveBeenCalledWith('ayse.y4821', '123456')
})

test('öğretmen: e-posta ve şifre; PIN yolu görünmez', async () => {
  mockRole = 'teacher'
  await render(<Login />)
  expect(screen.getByLabelText('E-posta')).toBeTruthy()
  expect(screen.getByLabelText('Şifre')).toBeTruthy()
  expect(screen.queryByLabelText('PIN')).toBeNull()
  expect(screen.queryByText("PIN'imi unuttum")).toBeNull()
  expect(screen.getByText('Şifremi unuttum')).toBeTruthy()
})

test('mod değişince yazılanlar temizlenir', async () => {
  mockRole = null
  await render(<Login />)
  await fireEvent.changeText(screen.getByLabelText('Kullanıcı adı'), 'ayse.y4821')
  await fireEvent.press(screen.getByText('Öğretmen'))
  expect(screen.getByLabelText('E-posta').props.value).toBe('')
})
