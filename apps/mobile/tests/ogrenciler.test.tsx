import { fireEvent, render, screen } from '@testing-library/react-native'

// Öğrenciler (P10b): FlashList — 500 öğrencide hepsi birden çizilmez;
// arama sanal listede de çalışır; ödev seçme modunda satır Ödev ver'i açar.
const row = (i: number) => ({
  student_id: `s${i}`,
  student_full_name: `Öğrenci ${String(i).padStart(3, '0')}`,
  exam_type: 'YKS',
  grade_level: '12',
  weeklyTotal: 4,
  weeklySubmitted: 2,
  overdue: 0,
  completion: 50,
  status: 'yolunda',
  signals: [],
  tags: [],
})
const mockQuery = {
  data: { rows: Array.from({ length: 500 }, (_, i) => row(i)), archived: [], tags: [] },
  isPending: false,
  isError: false,
  isRefetching: false,
  fetchStatus: 'idle',
  refetch: jest.fn(),
}
jest.mock('@/teacher/student-queries', () => ({
  useTeacherStudents: () => mockQuery,
  useRestoreStudent: () => ({ mutate: jest.fn(), isPending: false }),
}))
let mockParams: Record<string, string> = {}
const mockPush = jest.fn()
const mockSetParams = jest.fn()
const mockOwnParams = jest.fn()
const mockListeners: Record<string, () => void> = {}
jest.mock('expo-router', () => ({
  router: { push: (r: unknown) => mockPush(r), setParams: (p: unknown) => mockSetParams(p) },
  useLocalSearchParams: () => mockParams,
  useNavigation: () => ({
    setParams: (p: unknown) => mockOwnParams(p),
    addListener: (e: string, fn: () => void) => {
      mockListeners[e] = fn
      return () => delete mockListeners[e]
    },
  }),
}))
import Students from '@/app/(teacher)/(teacher-tabs)/ogrenciler'

beforeEach(() => {
  mockParams = {}
  jest.clearAllMocks()
})

test('500 öğrencide yalnız görünenler çizilir', async () => {
  await render(<Students />)
  const drawn = screen.queryAllByRole('link').length
  expect(drawn).toBeGreaterThan(0)
  expect(drawn).toBeLessThan(500)
})

test('arama sanal listede de çalışır; listenin sonundaki öğrenci bulunur', async () => {
  await render(<Students />)
  await fireEvent.changeText(screen.getByLabelText('Ara'), 'Öğrenci 499')
  expect(screen.getAllByRole('link')).toHaveLength(1)
  expect(screen.getByText('Öğrenci 499')).toBeTruthy()
})

test('ödev seçme modunda satır Ödev ver ekranını açar', async () => {
  mockParams = { hedef: 'odev' }
  await render(<Students />)
  expect(screen.getByText('Ödev için öğrenci seçin')).toBeTruthy()
  await fireEvent.press(screen.getAllByRole('link')[0])
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/odev-ver', params: { id: 's0' } })
})

// Simülatörde görüldü: Bugün → Ödev ver sonrası Öğrenciler sekmesi seçme
// modunda kalıyordu; "Öğrenci ekle" bir daha görünmüyordu.
test('ödev seçme modundan Vazgeç ile ve sekmeye dokununca çıkılır', async () => {
  mockParams = { hedef: 'odev' }
  await render(<Students />)
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }))
  expect(mockSetParams).toHaveBeenCalledWith({ hedef: undefined })
  mockListeners.tabPress?.()
  expect(mockOwnParams).toHaveBeenCalledWith({ hedef: undefined })
})

test('öğrenci seçilince seçme modu kapanır (geri dönünce normal liste)', async () => {
  mockParams = { hedef: 'odev' }
  await render(<Students />)
  await fireEvent.press(screen.getAllByRole('link')[0])
  expect(mockSetParams).toHaveBeenCalledWith({ hedef: undefined })
})

// Arşiv boşalınca "Aktif / Arşiv" seçicisi kalkıyor; seçili görünüm arşivde
// kalırsa öğretmenin aktif listeye dönecek düğmesi olmuyordu.
test('arşivdeki son öğrenci geri alınınca aktif listeye dönülür', async () => {
  const before = mockQuery.data
  const archived = [{ id: 'a1', fullName: 'Eski Öğrenci', detail: '', archivedAt: null }]
  mockQuery.data = { ...before, archived } as unknown as typeof before
  const { rerender } = await render(<Students />)
  await fireEvent.press(screen.getByText('Arşiv (1)'))
  expect(screen.getByText('Eski Öğrenci')).toBeTruthy()
  mockQuery.data = before
  await rerender(<Students />)
  expect(screen.queryAllByRole('link').length).toBeGreaterThan(0)
})
