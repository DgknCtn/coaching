import { fireEvent, render, screen } from '@testing-library/react-native'

// İLK HAFTA (docs/mobil-ux-plan.md §5.3): ad + sınav → kitap → ödev → hazır.
// Adım veriden bulunur; yarıda bırakan öğretmen kaldığı yerden sürer.
type Week = { student: { id: string; full_name: string; exam_type: string | null } | null; books: number; homework: number }
let mockWeek: Week
const mockCreate = jest.fn()
const mockPick = jest.fn()
const mockPush = jest.fn()
const mockReplace = jest.fn()
jest.mock('expo-router', () => ({ router: { push: (h: unknown) => mockPush(h), replace: (h: unknown) => mockReplace(h) } }))
jest.mock('@/teacher/student-queries', () => ({ useCreateStudent: () => ({ mutate: mockCreate, isPending: false }) }))
jest.mock('@/teacher/setup-queries', () => ({
  useFirstWeek: () => ({ data: mockWeek, isPending: false, isError: false }),
  useSuggestedBooks: () => ({ data: [{ id: 'k1', title: 'Problemler', subject: 'Matematik', publisher: 'Örnek', level_exam: 'TYT', library: true }], isPending: false, isError: false }),
  usePickFirstBook: () => ({ mutate: mockPick, isPending: false }),
}))
import Setup from '@/app/(teacher)/kurulum'

const student = { id: 's1', full_name: 'Ada Yıldız', exam_type: 'TYT' }
beforeEach(() => jest.clearAllMocks())

test('önce yalnız ad ve sınav', async () => {
  mockWeek = { student: null, books: 0, homework: 0 }
  await render(<Setup />)
  expect(screen.getByRole('button', { name: 'Devam' })).toBeDisabled()
  await fireEvent.changeText(screen.getByLabelText('Öğrencinin adı'), ' Ada Yıldız ')
  await fireEvent.press(screen.getByRole('button', { name: 'Devam' }))
  expect(mockCreate.mock.calls[0][0]).toMatchObject({ input: { fullName: 'Ada Yıldız' }, services: [] })
})

test('sonra kitap: seçince doğrudan ödev ekranı', async () => {
  mockWeek = { student, books: 0, homework: 0 }
  await render(<Setup />)
  await fireEvent.press(screen.getByRole('button', { name: /^Problemler/ }))
  expect(mockPick.mock.calls[0][0]).toMatchObject({ studentId: 's1', book: { id: 'k1', library: true } })
  mockPick.mock.calls[0][1].onSuccess()
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/odev-ver', params: { id: 's1', ilk: '1' } })
})

test('kitap atanmış, ödev verilmemişse ödevden sürer', async () => {
  mockWeek = { student, books: 1, homework: 0 }
  await render(<Setup />)
  await fireEvent.press(screen.getByRole('button', { name: 'İlk ödevi ver' }))
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/odev-ver', params: { id: 's1', ilk: '1' } })
})

test('ödev verilince ilk hafta hazır; giriş bilgileri gönderilir', async () => {
  mockWeek = { student, books: 1, homework: 1 }
  await render(<Setup />)
  expect(screen.getByText(/^Ada.*ilk haftası hazır/)).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: 'Giriş bilgilerini gönder' }))
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/ogrenci-erisim', params: { id: 's1' } })
})
