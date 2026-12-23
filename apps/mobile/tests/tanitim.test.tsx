import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Share } from 'react-native'
import { fireEvent, render, screen } from '@testing-library/react-native'

// KARŞILAMA VE DENEME (docs/mobil-ux-plan.md §5.1–5.4): slayt yok, kişi
// uygulamayı örnek veriyle kullanır. En çok 3 adım, "Geç" hep görünür.
let mockRole: 'teacher' | 'student' | 'parent' = 'teacher'
const mockComplete = jest.fn()
const mockSetRole = jest.fn()
const mockPush = jest.fn()
jest.mock('expo-router', () => ({ router: { push: (h: string) => mockPush(h) } }))
jest.mock('@/lib/onboarding', () => ({
  useOnboardingRole: () => mockRole,
  onboarding: { complete: () => mockComplete(), setRole: (r: string) => mockSetRole(r) },
}))
// Kaydırma hareketinin kendisi swipe-card.test'te; burada karar yeter.
jest.mock('@/ui/swipe-card', () => {
  const { View } = jest.requireActual('react-native')
  const { useImperativeHandle } = jest.requireActual('react')
  return {
    SwipeCard: ({ ref, children, onLeave }: { ref: React.Ref<unknown>; children: React.ReactNode; onLeave: (s: string) => void }) => {
      useImperativeHandle(ref, () => ({ leave: (s: string) => onLeave(s) }))
      return <View>{children}</View>
    },
  }
})
import Welcome from '@/app/(onboarding)/index'
import RoleSelect from '@/app/(onboarding)/rol'
import Demo from '@/app/(onboarding)/tanitim'

const tap = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }))

beforeEach(() => jest.clearAllMocks())

test('karşılama: tek başlık, iki düğme', async () => {
  await render(<Welcome />)
  expect(screen.getByText('Çalışmanın izi kalsın.')).toBeTruthy()
  expect(screen.getAllByRole('button')).toHaveLength(2)
  await tap('Başla')
  expect(mockPush).toHaveBeenCalledWith('/rol')
  await tap('Hesabım var')
  expect(mockComplete).toHaveBeenCalledTimes(1)
})

test('rol seçimi denemeyi açar', async () => {
  await render(<RoleSelect />)
  await tap(/^Veliyim/)
  expect(mockSetRole).toHaveBeenCalledWith('parent')
  expect(mockPush).toHaveBeenCalledWith('/tanitim')
})

test('öğretmen: onaylar, ödev verir, haftanın dolduğunu görür', async () => {
  mockRole = 'teacher'
  await render(<Demo />)
  expect(screen.getByLabelText('1. adım, toplam 3')).toBeTruthy()
  // İş yapılmadan "Devam" yok; "Geç" hep var.
  expect(screen.queryByRole('button', { name: 'Devam' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Geç' })).toBeTruthy()
  await tap('Onayla')
  await tap('Devam')
  await fireEvent.press(screen.getByText('Sayfa 42–56'))
  await tap('Ödevi ver')
  await tap('Devam')
  expect(screen.getByLabelText('3. adım, toplam 3')).toBeTruthy()
  await tap('Giriş yap')
  expect(mockComplete).toHaveBeenCalledTimes(1)
})

test('öğrenci: çalışma bitirir, soruyu deftere ekler, günü bitirir', async () => {
  mockRole = 'student'
  await render(<Demo />)
  await fireEvent.press(screen.getByRole('checkbox'))
  await tap('Devam')
  await tap('Hata Defteri’ne ekle')
  await tap('Devam')
  await fireEvent.press(screen.getByRole('checkbox'))
  expect(screen.getByText('Bugünün izi tamam.')).toBeTruthy()
})

test('veli: cümle, grafik, örnek bildirim', async () => {
  mockRole = 'parent'
  await render(<Demo />)
  expect(screen.getByText("Elif bu hafta 12 çalışmanın 9'unu bitirdi.")).toBeTruthy()
  await tap('Devam')
  await tap(/^3 hafta önce/)
  expect(screen.getByText('3 hafta önce: 8 çalışma')).toBeTruthy()
  await tap('Devam')
  expect(screen.getByText(/haftalık özeti hazır/)).toBeTruthy()
})

test('"Geç" her adımda denemeyi bitirir', async () => {
  mockRole = 'parent'
  await render(<Demo />)
  await tap('Devam')
  await tap('Geç')
  expect(mockComplete).toHaveBeenCalledTimes(1)
})

test('öğrenci ve veli hesap açmaz; öğretmenini davet edebilir', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'dismissedAction', activityType: undefined })
  mockRole = 'parent'
  await render(<Demo />)
  await tap('Devam')
  await tap('Devam')
  await tap('Öğretmeniniz henüz İZ kullanmıyor mu?')
  expect(share.mock.calls[0][0]).toMatchObject({ message: expect.stringContaining('https://') })
  expect(screen.queryByText(/hesap aç/i)).toBeNull()
})

test('deneme kodu ağa ve veritabanına hiç erişmez', () => {
  const dir = join(__dirname, '../src/demo')
  for (const f of readdirSync(dir)) {
    expect(readFileSync(join(dir, f), 'utf8')).not.toMatch(/supabase|@\/lib\/api|fetch\(|react-query|\/queries|loaders\//i)
  }
})
