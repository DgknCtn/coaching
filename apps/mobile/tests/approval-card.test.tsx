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
  batchTitle: 'Hafta 3',
  dueDate: '2026-12-01',
  studentId: 's',
  studentName: 'Ali Yılmaz',
  bookTitle: 'Limit',
  trackingMode: 'test',
  what: 'Türev, test 1–2',
  submittedAt: null,
  count: 2,
  items: [
    { id: 'i1', sectionTitle: 'Türev', sectionOrderIndex: 1, unitTitle: 'Test 1', unitOrderIndex: 1, submittedAt: null, studiedOn: null },
    { id: 'i2', sectionTitle: 'Türev', sectionOrderIndex: 1, unitTitle: 'Test 2', unitOrderIndex: 2, submittedAt: null, studiedOn: null },
  ],
}

beforeEach(() => jest.clearAllMocks())

test('kart açılmadan hangi çalışmalar olduğu okunur', async () => {
  await render(<GroupCard group={group} mode="approval" />)
  expect(screen.getByText('Türev, test 1–2')).toBeTruthy()
  // Satır iki ayrı ödevi birleştirebilir; tek bir teslim günü yazılmaz.
  expect(screen.queryByText(/teslim/)).toBeNull()
})

test('geciken kart kaç gün geciktiğini söyler', async () => {
  jest.useFakeTimers({ now: new Date('2026-12-05T12:00:00+03:00') })
  await render(<GroupCard group={group} mode="overdue" />)
  expect(screen.getByText('4 gündür gecikiyor')).toBeTruthy()
  jest.useRealTimers()
})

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
