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
jest.mock('expo-router', () => ({ router: { push: (r: unknown) => mockPush(r) }, useLocalSearchParams: () => mockParams }))
import Students from '@/app/(teacher)/ogrenciler'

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
