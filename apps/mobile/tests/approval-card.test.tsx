import { fireEvent, render, screen } from '@testing-library/react-native'

const mockSelected = jest.fn()
const mockApprove = jest.fn()
const mockReject = jest.fn()
jest.mock('@/teacher/approval-queries', () => ({
  useApproveSelected: () => ({ mutate: mockSelected, isPending: false }),
  useApproveItem: () => ({ mutate: mockApprove, isPending: false }),
  useRejectItem: () => ({ mutate: mockReject, isPending: false }),
}))
import { GroupCard } from '@/teacher/approval-card'

const group = {
  key: 'k',
  batchId: 'b',
  bookId: 'bk',
  batchTitle: 'Hafta 3',
  dueDate: '2026-12-01',
  studentId: 's',
  studentName: 'Ali Yılmaz',
  bookTitle: 'Limit',
  trackingMode: 'test',
  count: 2,
  items: [
    { id: 'i1', sectionTitle: 'Türev', unitTitle: 'Test 1', submittedAt: null, studiedOn: null },
    { id: 'i2', sectionTitle: 'Türev', unitTitle: 'Test 2', submittedAt: null, studiedOn: null },
  ],
}

beforeEach(() => jest.clearAllMocks())

test('grubu toplu onaylar', async () => {
  await render(<GroupCard group={group} mode="approval" />)
  await fireEvent.press(screen.getByRole('button', { name: '2 çalışmayı onayla' }))
  expect(mockSelected).toHaveBeenCalledWith(['i1', 'i2'])
})

test('kalemi notla geri gönderir', async () => {
  await render(<GroupCard group={group} mode="approval" />)
  await fireEvent.press(screen.getByText('Ali Yılmaz'))
  await fireEvent.press(screen.getAllByRole('button', { name: 'Geri gönder' })[0])
  await fireEvent.changeText(screen.getByLabelText('İade notu (isteğe bağlı)'), 'Son soruyu tekrar çöz')
  await fireEvent.press(screen.getAllByRole('button', { name: 'Geri gönder' })[0])
  expect(mockReject).toHaveBeenCalledWith({ id: 'i1', note: 'Son soruyu tekrar çöz' }, expect.anything())
})

test('gecikenlerde onay düğmesi yok', async () => {
  await render(<GroupCard group={group} mode="overdue" />)
  expect(screen.queryByRole('button', { name: '2 çalışmayı onayla' })).toBeNull()
})
