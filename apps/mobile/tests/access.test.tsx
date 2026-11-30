import { render, screen } from '@testing-library/react-native'

let mockAccess: unknown = { kind: 'none' }
jest.mock('@/auth/session', () => ({
  useAuth: () => ({ state: { status: "signedIn", access: mockAccess }, signOut: jest.fn(), refresh: jest.fn() }),
}))
import AccessScreen from '@/app/erisim'

// Apple 3.1.1: erişim ekranı nötr — satın alma, fiyat ya da web yönlendirmesi yok.
const SALES = /satın|fiyat|₺|TL\b|abonelik|yükselt|plan seç|lisans al|web/i

test.each([
  [{ kind: 'closed', isTeacher: true, workspaceName: 'Ali Koçluk' }, 'Bu çalışma alanına erişim şu an kapalı'],
  [{ kind: 'closed', isTeacher: false, workspaceName: null }, 'Çalışma alanına erişim şu an kapalı'],
  [{ kind: 'none' }, 'Hesabınız bir çalışma alanına bağlı değil'],
  [{ kind: 'error' }, 'Bilgileriniz yüklenemedi'],
])('%j', async (a, title) => {
  mockAccess = a
  await render(<AccessScreen />)
  expect(screen.getByText(title)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Çıkış yap' })).toBeTruthy()
  const all = screen.toJSON()
  expect(JSON.stringify(all)).not.toMatch(SALES)
})
