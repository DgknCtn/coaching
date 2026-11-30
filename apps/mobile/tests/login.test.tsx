import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'

const mockSignIn = jest.fn()
jest.mock('@/auth/session', () => ({ useAuth: () => ({ signIn: mockSignIn }) }))
const mockApi = jest.fn()
jest.mock('@/lib/api', () => ({ api: (...a: unknown[]) => mockApi(...a) }))
jest.mock('@/lib/onboarding', () => ({ useOnboardingRole: () => 'student' }))

import Login from '@/app/giris'
import { usePreventScreenCapture } from 'expo-screen-capture'

beforeEach(() => {
  mockSignIn.mockReset()
  mockApi.mockReset()
})

test('rolüne göre başlık, ekran görüntüsü engeli, kayıt yok', async () => {
  await render(<Login />)
  expect(screen.getByText('Öğrenci girişi')).toBeTruthy()
  expect(usePreventScreenCapture).toHaveBeenCalled()
  expect(screen.queryByText(/kayıt ol|hesap oluştur/i)).toBeNull()
  expect(screen.getAllByText('Hesabınızı öğretmeniniz ya da kurumunuz oluşturur.').length).toBe(1)
})

test('sunucunun hata mesajını gösterir', async () => {
  mockSignIn.mockResolvedValue({ error: 'Kullanıcı adı ya da PIN hatalı.' })
  await render(<Login />)
  await fireEvent.changeText(screen.getByLabelText('E-posta veya kullanıcı adı'), 'ali.y1234')
  await fireEvent.changeText(screen.getByLabelText('Şifre veya PIN'), '123456')
  await fireEvent.press(screen.getByRole('button', { name: 'Giriş yap' }))
  await waitFor(() => expect(screen.getByText('Kullanıcı adı ya da PIN hatalı.')).toBeTruthy())
  expect(mockSignIn).toHaveBeenCalledWith('ali.y1234', '123456')
})

test('kullanıcı adında PIN alanı 6 haneli sayı klavyesi', async () => {
  await render(<Login />)
  await fireEvent.changeText(screen.getByLabelText('E-posta veya kullanıcı adı'), 'ali.y1234')
  const pin = screen.getByLabelText('Şifre veya PIN')
  expect(pin.props.keyboardType).toBe('number-pad')
  expect(pin.props.maxLength).toBe(6)
  await fireEvent.changeText(screen.getByLabelText('E-posta veya kullanıcı adı'), 'koc@ornek.com')
  expect(screen.getByLabelText('Şifre veya PIN').props.keyboardType).toBe('default')
})

test("PIN'imi unuttum: istek gider, nötr onay görünür", async () => {
  mockApi.mockResolvedValue({ ok: true, data: { ok: true } })
  await render(<Login />)
  await fireEvent.changeText(screen.getByLabelText('E-posta veya kullanıcı adı'), 'ali.y1234')
  await fireEvent.press(screen.getByRole('button', { name: "PIN'imi unuttum" }))
  await fireEvent.press(screen.getByRole('button', { name: 'PIN isteği gönder' }))
  await waitFor(() =>
    expect(screen.getByText('İsteğin iletildi. Öğretmenin yeni PIN verince sana iletecek.')).toBeTruthy()
  )
  expect(mockApi).toHaveBeenCalledWith('/api/mobile/auth/pin-reset', { body: { username: 'ali.y1234' } })
})
