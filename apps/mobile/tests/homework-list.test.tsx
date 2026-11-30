import { fireEvent, render, screen } from '@testing-library/react-native'

const mockSubmit = jest.fn()
const mockRevert = jest.fn()
const mockBatch = jest.fn()
jest.mock('@/student/homework-queries', () => ({
  useSubmitItem: () => ({ mutate: mockSubmit, isPending: false }),
  useRevertItem: () => ({ mutate: mockRevert, isPending: false }),
  useSubmitBatch: () => ({ mutate: mockBatch, isPending: false }),
}))
import { BatchCard } from '@/student/homework-list'

// Web'in öğrenci ödev listesiyle aynı düğme kuralları (R7-06.04).
const item = (id: string, status: string, extra: Record<string, unknown> = {}) => ({
  id,
  status,
  completed_at: null,
  teacher_note: null,
  rejected_at: null,
  submitted_at: null,
  book_id: 'b',
  books: { title: 'Kitap', subject: null, tracking_mode: null },
  book_sections: { id: 's', title: 'Bölüm', order_index: 1 },
  book_tests: { id: `t-${id}`, title: `Test ${id}`, order_index: Number(id), page_start: null },
  ...extra,
})

const batch = {
  id: 'batch-1',
  title: 'Bu haftanın ödevi',
  description: null,
  due_date: '2999-01-01',
  status: 'active',
  weekly_flow_id: null,
  homework_items: [
    item('1', 'completed'),
    item('2', 'pending_approval'),
    item('3', 'pending', { rejected_at: '2026-01-01', teacher_note: 'Son iki soruyu tekrar çöz.' }),
    item('4', 'pending'),
    item('5', 'cancelled'),
  ],
}

beforeEach(() => jest.clearAllMocks())

test('onaylanan kalemde düğme yok, rozet var; iptal edilen görünmez', async () => {
  await render(<BatchCard batch={batch} state="assigned" />)
  expect(screen.getByText('Tamamlandı')).toBeTruthy()
  expect(screen.queryByText('Test 5')).toBeNull()
  // 2 onay bekleyen + 1 iade + 1 yapılacak → 3 kalem düğmesi
  expect(screen.getAllByRole('button').filter(b => /Onaya gönder|Geri al|Yeniden gönder/.test(b.props.accessibilityLabel)).length).toBe(3)
})

test('onay bekleyende geri al, iadede not ve yeniden gönder', async () => {
  await render(<BatchCard batch={batch} state="assigned" />)
  await fireEvent.press(screen.getByRole('button', { name: 'Geri al' }))
  expect(mockRevert).toHaveBeenCalledWith('2')
  expect(screen.getByText('Son iki soruyu tekrar çöz.')).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: 'Yeniden gönder' }))
  expect(mockSubmit).toHaveBeenCalledWith('3')
  await fireEvent.press(screen.getByRole('button', { name: 'Onaya gönder' }))
  expect(mockSubmit).toHaveBeenCalledWith('4')
})

test('birden çok bekleyen varsa toplu gönderim', async () => {
  await render(<BatchCard batch={batch} state="assigned" />)
  await fireEvent.press(screen.getByRole('button', { name: 'Kalan 2 çalışmayı onaya gönder' }))
  expect(mockBatch).toHaveBeenCalledWith('batch-1')
})
