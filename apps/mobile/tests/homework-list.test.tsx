import { fireEvent, render, screen } from '@testing-library/react-native'

import type { StudentBatch, StudentHomeworkItem } from '@iz/shared/loaders/student-homework'

const mockComplete = jest.fn()
const mockUndo = jest.fn()
jest.mock('@/student/haftam-queries', () => ({
  useCompleteCard: () => ({ mutate: mockComplete, isPending: false }),
  useUndoCard: () => ({ mutate: mockUndo, isPending: false }),
}))
let mockPending = new Set<string>()
jest.mock('@/student/use-student', () => ({ useStudent: () => ({ data: { studentId: 'stu-1', workspaceId: 'w' } }) }))
jest.mock('@/student/outbox-sync', () => ({ usePendingWorkIds: () => mockPending }))
import { BatchCard } from '@/student/homework-list'

// Web'in öğrenci ödev kartıyla aynı kurallar (web-ux-plan O2, O3): ödev ve
// kitap başına tek kart, tek söz ("Bitirdim"), üstü çizili yazı yok.
const item = (no: number, status: string, extra: Partial<StudentHomeworkItem> = {}): StudentHomeworkItem => ({
  id: String(no),
  status,
  completed_at: null,
  teacher_note: null,
  rejected_at: null,
  submitted_at: null,
  book_id: 'b',
  books: { title: 'Biyoloji', subject: null, tracking_mode: 'page' },
  book_sections: { id: 's', title: 'Sinir Sistemi', order_index: 1 },
  book_tests: { id: `t-${no}`, title: `${no}. sayfa`, order_index: no, page_start: no },
  ...extra,
})
const pages = (from: number, to: number, status: string) => Array.from({ length: to - from + 1 }, (_, i) => item(from + i, status))
const batch = (homework_items: StudentHomeworkItem[]): StudentBatch => ({
  id: 'batch-1',
  title: 'Bu haftanın ödevi',
  description: null,
  due_date: '2020-01-01',
  status: 'active',
  weekly_flow_id: null,
  homework_items,
})
const example = batch([...pages(4, 8, 'pending_approval'), ...pages(9, 27, 'pending'), item(28, 'cancelled')])
const ids = (from: number, to: number) => pages(from, to, '').map(i => i.id)

beforeEach(() => {
  jest.clearAllMocks()
  mockPending = new Set()
})

test('24 sayfa tek kart: hangi sayfalar, ne kadarı bitti; sayfalar tek tek dizilmez', async () => {
  await render(<BatchCard batch={example} />)
  expect(screen.getByText('Sinir Sistemi, sayfa 4–27')).toBeTruthy()
  expect(screen.getByText("24 sayfanın 5'i gönderildi, onay bekliyor. 19 sayfa gecikti.")).toBeTruthy()
  expect(screen.getByText('Biyoloji · Kalan: sayfa 9–27')).toBeTruthy()
  expect(screen.queryByText('9. sayfa')).toBeNull()
  expect(JSON.stringify(screen.toJSON())).not.toContain('line-through')
})

test('"Hepsini bitirdim" kalanların hepsini gönderir', async () => {
  await render(<BatchCard batch={example} />)
  await fireEvent.press(screen.getByRole('button', { name: 'Hepsini bitirdim' }))
  expect(mockComplete).toHaveBeenCalledWith({ ids: ids(9, 27), label: 'Sinir Sistemi, sayfa 9–27' })
})

test('"Şu sayfaya kadar": ne gönderileceği önce yazar, sonra yalnız o kadarı gider', async () => {
  await render(<BatchCard batch={example} />)
  const finish = screen.getByRole('button', { name: 'Bitirdim' })
  expect(finish.props.accessibilityState.disabled).toBe(true)
  await fireEvent.changeText(screen.getByLabelText('Şu sayfaya kadar'), '12')
  expect(screen.getByText('Gönderilecek: Sinir Sistemi, sayfa 9–12 · 4 sayfa')).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: 'Bitirdim' }))
  expect(mockComplete).toHaveBeenCalledWith({ ids: ids(9, 12), label: 'Sinir Sistemi, sayfa 9–12' })
})

test('kalan iş yoksa söyler, göndermez', async () => {
  await render(<BatchCard batch={example} />)
  await fireEvent.changeText(screen.getByLabelText('Şu sayfaya kadar'), '6')
  expect(screen.getByText('Buraya kadar kalan çalışma yok.')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Bitirdim' }).props.accessibilityState.disabled).toBe(true)
})

test('gönderilen iş karttan geri alınır; onaylananda düğme yoktur (R7-06.04)', async () => {
  await render(<BatchCard batch={example} />)
  await fireEvent.press(screen.getByRole('button', { name: 'Geri al (5 sayfa)' }))
  expect(mockUndo).toHaveBeenCalledWith(ids(4, 8))

  await render(<BatchCard batch={batch(pages(4, 5, 'completed'))} />)
  expect(screen.getByText('2 sayfanın hepsi tamamlandı.')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /[Bb]itirdim|Geri al/ })).toBeNull()
})

test('öğretmenin notu hemen görünür; tek tek işaretlemek ayrıntıda', async () => {
  const back = { rejected_at: '2020-01-02', teacher_note: 'Son iki soruyu tekrar çöz.' }
  await render(<BatchCard batch={batch([item(9, 'pending', back), item(10, 'pending')])} />)
  expect(screen.getByText('Tekrar bak: Sinir Sistemi, sayfa 9')).toBeTruthy()
  expect(screen.getByText('Son iki soruyu tekrar çöz.')).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: 'Tek tek göster' }))
  await fireEvent.press(screen.getByRole('button', { name: 'Bitirdim: 10. sayfa' }))
  expect(mockComplete).toHaveBeenCalledWith({ ids: ['10'], label: 'Sinir Sistemi, sayfa 10' })
})

test('çevrimdışı kuyruktaki iş "gönderilecek" görünür, ikinci kez gönderilmez', async () => {
  mockPending = new Set(['9', '10'])
  await render(<BatchCard batch={batch(pages(9, 11, 'pending'))} />)
  expect(screen.getByText('2 sayfa internet gelince gönderilecek')).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: 'Bitirdim' }))
  expect(mockComplete).toHaveBeenCalledWith({ ids: ['11'], label: 'Sinir Sistemi, sayfa 11' })
})

test('test numarası bölümde baştan başlıyorsa listeden seçilir', async () => {
  const test = (no: number, id: string, title: string) =>
    item(no, 'pending', { id: `${id}-${no}`, books: { title: 'Matematik', subject: null, tracking_mode: 'test' }, book_sections: { id, title, order_index: id === 'turev' ? 1 : 2 } })
  await render(<BatchCard batch={batch([test(1, 'turev', 'Türev'), test(2, 'turev', 'Türev'), test(1, 'limit', 'Limit')])} />)
  await fireEvent.press(screen.getByRole('button', { name: 'Şu teste kadar: Seç' }))
  await fireEvent.press(screen.getByText('Türev, test 2'))
  await fireEvent.press(screen.getByRole('button', { name: 'Bitirdim' }))
  expect(mockComplete).toHaveBeenCalledWith({ ids: ['turev-1', 'turev-2'], label: 'Türev, test 1–2' })
})
