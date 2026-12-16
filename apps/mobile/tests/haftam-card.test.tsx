import { fireEvent, render, screen } from '@testing-library/react-native'

const mockComplete = jest.fn()
const mockUndo = jest.fn()
const mockMove = jest.fn()
const mockItemNote = jest.fn()
jest.mock('@/student/haftam-queries', () => ({
  useCompleteCard: () => ({ mutate: mockComplete, isPending: false }),
  useUndoCard: () => ({ mutate: mockUndo, isPending: false }),
  useMoveCard: () => ({ mutate: mockMove, isPending: false }),
  useDayNote: () => ({ mutate: jest.fn(), isPending: false }),
  useAddPersonal: () => ({ mutate: jest.fn(), isPending: false }),
  useTogglePersonal: () => ({ mutate: jest.fn(), isPending: false }),
  useDeletePersonal: () => ({ mutate: jest.fn(), isPending: false }),
  useTaskDone: () => ({ mutate: jest.fn(), isPending: false }),
  useChecklistItem: () => ({ mutate: jest.fn(), isPending: false }),
  useTaskMinutes: () => ({ mutate: jest.fn(), isPending: false }),
  useAddOwnTask: () => ({ mutate: jest.fn(), isPending: false }),
  useDeleteOwnTask: () => ({ mutate: jest.fn(), isPending: false }),
  useItemNote: () => ({ mutate: mockItemNote, isPending: false }),
}))
let mockPending = new Set<string>()
jest.mock('@/student/use-student', () => ({ useStudent: () => ({ data: { studentId: 'stu-1', workspaceId: 'w' } }) }))
jest.mock('@/student/outbox-sync', () => ({ usePendingWorkIds: () => mockPending }))
import { WorkCard } from '@/student/haftam-parts'

// Web Haftam kartıyla aynı kurallar (R8 §8-§11).
const work = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  bookTitle: 'Limit Kitabı',
  sectionTitle: 'Türev',
  testTitle: `Test ${id}`,
  plannedForDate: '2026-12-01',
  submitted: false,
  approved: false,
  returned: false,
  lateAdded: false,
  bookId: 'b',
  sectionId: 's',
  note: null,
  teacherNote: null,
  ...extra,
})
const card = (extra: Record<string, unknown> = {}) => ({
  key: 'k',
  bookTitle: 'Limit Kitabı',
  sectionTitle: 'Türev',
  unitLabel: 'Test 1-2',
  works: [work('1'), work('2')],
  submitted: false,
  approved: false,
  hasReturned: false,
  lateAdded: false,
  ...extra,
})
const days = [
  { date: '2026-12-01', weekday: 2, delivered: 0, planned: 2, cards: [], dayNote: null, personalItems: [] },
  { date: '2026-12-02', weekday: 3, delivered: 0, planned: 0, cards: [], dayNote: null, personalItems: [] },
]

beforeEach(() => {
  jest.clearAllMocks()
  mockPending = new Set()
})

test('çevrimdışı kuyruktaki kart bitmiş görünür, "gönderilecek" der, tekrar tiklenemez ve geri alınamaz', async () => {
  mockPending = new Set(['1'])
  await render(<WorkCard card={card()} days={days} currentDate="2026-12-01" />)
  expect(screen.getByText('İnternet gelince gönderilecek')).toBeTruthy()
  expect(screen.getByRole('checkbox').props.accessibilityState).toMatchObject({ checked: true, disabled: true })
  expect(screen.queryByRole('button', { name: 'Geri al' })).toBeNull()
  await fireEvent.press(screen.getByRole('checkbox'))
  expect(mockComplete).not.toHaveBeenCalled()
})

test('tik kartın bütün kalemlerini teslim eder', async () => {
  await render(<WorkCard card={card()} days={days} currentDate="2026-12-01" />)
  await fireEvent.press(screen.getByRole('checkbox'))
  expect(mockComplete).toHaveBeenCalledWith({ ids: ['1', '2'], label: expect.stringContaining('Limit Kitabı') })
})

test('teslim edilen kartta tik ve "Geri al" geri alır', async () => {
  await render(<WorkCard card={card({ submitted: true })} days={days} currentDate="2026-12-01" />)
  await fireEvent.press(screen.getByRole('button', { name: 'Geri al' }))
  expect(mockUndo).toHaveBeenCalledWith(['1', '2'])
})

test('onaylanan kart: tik kapalı, geri alma ve taşıma yok', async () => {
  await render(<WorkCard card={card({ submitted: true, approved: true })} days={days} currentDate="2026-12-01" />)
  expect(screen.getByRole('checkbox').props.accessibilityState.disabled).toBe(true)
  expect(screen.queryByRole('button', { name: 'Geri al' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Günü değiştir' })).toBeNull()
  expect(screen.getByText('Öğretmenin onayladı')).toBeTruthy()
})

test('iade: "Tekrar bak" ve öğretmenin notu; "red" dili yok', async () => {
  const c = card({ hasReturned: true, works: [work('1', { teacherNote: 'Son soruları tekrar çöz.' }), work('2')] })
  await render(<WorkCard card={c} days={days} currentDate="2026-12-01" />)
  expect(screen.getByText('Tekrar bak')).toBeTruthy()
  expect(screen.getByText('Son soruları tekrar çöz.')).toBeTruthy()
  expect(screen.queryByText(/reddedildi|red/i)).toBeNull()
})

test('günü değiştir ve plandan çıkar', async () => {
  await render(<WorkCard card={card()} days={days} currentDate="2026-12-01" />)
  await fireEvent.press(screen.getByRole('button', { name: 'Günü değiştir' }))
  await fireEvent.press(screen.getByText('Çar'))
  expect(mockMove).toHaveBeenCalledWith({ ids: ['1', '2'], date: '2026-12-02' })
  await fireEvent.press(screen.getByRole('button', { name: 'Günü değiştir' }))
  await fireEvent.press(screen.getByText('Plandan çıkar'))
  expect(mockMove).toHaveBeenLastCalledWith({ ids: ['1', '2'], date: null })
})

test('tek çalışmalık kartta çalışma notu; boşaltmak da kaydedilir (boş = sil)', async () => {
  await render(<WorkCard card={card({ works: [work('1', { note: 'Eski not' })] })} days={days} currentDate="2026-12-01" />)
  await fireEvent.changeText(screen.getByLabelText('Çalışma notu'), '')
  await fireEvent.press(screen.getByRole('button', { name: 'Notu kaydet' }))
  expect(mockItemNote).toHaveBeenCalledWith({ id: '1', text: '' })
})
