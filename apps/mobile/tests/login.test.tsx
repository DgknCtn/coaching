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

test('ekran görüntüsü engeli, kayıt yok, hesabı öğretmen açar', async () => {
  await render(<Login />)
  expect(usePreventScreenCapture).toHaveBeenCalled()
  expect(screen.queryByText(/kayıt ol|hesap oluştur/i)).toBeNull()
  expect(screen.getByText(/Hesabını öğretmenin oluşturur/)).toBeTruthy()
})

test('sunucunun hata mesajını gösterir', async () => {
  mockSignIn.mockResolvedValue({ error: 'Kullanıcı adı ya da PIN hatalı.' })
  await render(<Login />)
  await fireEvent.changeText(screen.getByLabelText('Kullanıcı adı'), 'ali.y1234')
  await fireEvent.changeText(screen.getByLabelText('PIN'), '123456')
  await fireEvent.press(screen.getByRole('button', { name: 'Giriş yap' }))
  await waitFor(() => expect(screen.getByText('Kullanıcı adı ya da PIN hatalı.')).toBeTruthy())
  expect(mockSignIn).toHaveBeenCalledWith('ali.y1234', '123456')
})

test("PIN'imi unuttum: istek gider, nötr onay görünür", async () => {
  mockApi.mockResolvedValue({ ok: true, data: { ok: true } })
  await render(<Login />)
  await fireEvent.changeText(screen.getByLabelText('Kullanıcı adı'), 'ali.y1234')
  await fireEvent.press(screen.getByRole('button', { name: "PIN'imi unuttum" }))
  await fireEvent.press(screen.getByRole('button', { name: 'PIN isteği gönder' }))
  await waitFor(() =>
    expect(screen.getByText('İsteğin iletildi. Öğretmenin yeni PIN verince sana iletecek.')).toBeTruthy()
  )
  expect(mockApi).toHaveBeenCalledWith('/api/mobile/auth/pin-reset', { body: { username: 'ali.y1234' } })
})
