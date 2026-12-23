import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { localDateString } from '@iz/shared/homework-status'

// ÖDEV VER 3 ADIM (docs/mobil-ux-plan.md §6.1): kitap → sayfa → gün.
const mockBack = jest.fn()
jest.mock('expo-router', () => ({ router: { back: () => mockBack(), push: jest.fn() }, Stack: { Screen: () => null }, useLocalSearchParams: () => ({ id: 's1' }) }))
const mockPublish = jest.fn()
let mockData: Record<string, unknown>
jest.mock('@/teacher/homework-queries', () => ({
  useHomeworkNew: () => ({ data: mockData, isPending: false, isError: false }),
  usePublishHomework: () => ({ mutate: mockPublish, isPending: false }),
}))
jest.mock('@/teacher/student-queries', () => ({
  useStudentDetail: () => ({ data: { student: { full_name: 'Ada Yıldız' }, week: { trail: [{ date: '2026-12-21', total: 1, done: 1 }] } } }),
}))
import AssignHomework from '@/app/(teacher)/odev-ver'

const tests = (states: string) => [...states].map((s, i) => ({ id: `t${i + 1}`, title: `Test ${i + 1}`, orderIndex: i + 1, state: s === '.' ? 'not_assigned' : 'completed' }))
const book = (bookId: string, title: string, states: string) => ({ bookId, assignmentId: `a-${bookId}`, title, subject: 'TYT Biyoloji', trackingMode: 'test', sections: [{ id: `s-${bookId}`, title: 'Hücre', tests: tests(states) }] })
beforeEach(() => {
  jest.clearAllMocks()
  mockData = {
    term: { id: 'd1', name: 'Güz' },
    books: [book('k1', 'Limit', '...'), book('k2', 'Biyoloji', 'xx...')],
    recent: [{ bookId: 'k2', lastCount: 2 }],
    defaultDueAt: '2026-12-28T17:00:00Z',
    defaultDueSource: 'flow',
  }
})
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }))

test('kaldığı yerden devam: iki dokunuşla yayınlanır', async () => {
  await render(<AssignHomework />)
  expect(screen.getByLabelText('Adım 1 / 3: Kitap')).toBeTruthy()
  expect(screen.getByText('Hücre, test 3–4')).toBeTruthy()
  await press('Kaldığı yerden devam et')
  expect(screen.getByLabelText('Adım 3 / 3: Gün')).toBeTruthy()
  await press('Yayınla (2)')
  expect(mockPublish).toHaveBeenCalledWith(
    expect.objectContaining({
      studentId: 's1',
      termId: 'd1',
      dueDate: '2026-12-28',
      dueAt: '2026-12-28T17:00:00Z',
      items: [
        { student_book_assignment_id: 'a-k2', book_test_id: 't3' },
        { student_book_assignment_id: 'a-k2', book_test_id: 't4' },
      ],
    }),
    expect.anything()
  )
})

test('son kullanılan kitap önce', async () => {
  await render(<AssignHomework />)
  const rows = screen.getAllByRole('button', { name: /TYT Biyoloji/ }).map(r => r.props.accessibilityLabel)
  expect(rows).toEqual(['Biyoloji, TYT Biyoloji', 'Limit, TYT Biyoloji'])
})

test('kitap → sayfa → gün; geri dönünce seçim durur, kitap değişince sıfırlanır', async () => {
  await render(<AssignHomework />)
  await press('Limit, TYT Biyoloji')
  expect(screen.getByLabelText('Adım 2 / 3: Çalışma')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Çalışma seçin' })).toBeDisabled()
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Test 1' }))
  await press('Devam (1 seçili)')
  await press('Geri')
  expect(screen.getByRole('checkbox', { name: 'Test 1' })).toBeChecked()
  await press('Geri')
  await press('Biyoloji, TYT Biyoloji')
  expect(screen.getByRole('button', { name: 'Çalışma seçin' })).toBeDisabled()
})

test('yayınlanınca kart haftaya uçar, sonra sayfa kapanır', async () => {
  jest.useFakeTimers()
  await render(<AssignHomework />)
  await press('Kaldığı yerden devam et')
  await press('Yayınla (2)')
  await act(async () => mockPublish.mock.calls[0][1].onSuccess())
  expect(screen.getByText('Ada Yıldız: ödev haftasına eklendi')).toBeTruthy()
  expect(mockBack).not.toHaveBeenCalled()
  await act(async () => jest.advanceTimersByTime(1500))
  expect(mockBack).toHaveBeenCalledTimes(1)
  jest.useRealTimers()
})

test('ders planı yoksa teslim günü bir hafta sonrası gelir', async () => {
  mockData = { ...mockData, defaultDueAt: null, defaultDueSource: null } as typeof mockData
  await render(<AssignHomework />)
  await press('Kaldığı yerden devam et')
  await press('Yayınla (2)')
  const sent = mockPublish.mock.calls[0][0]
  expect(sent.dueDate).toBe(localDateString(new Date(Date.now() + 7 * 86_400_000)))
  expect(sent.dueAt).toBeUndefined()
})
