import { Alert } from 'react-native'
import { act, fireEvent, render, screen, within } from '@testing-library/react-native'

// Hata Defteri: fotoğraf ızgarası, ders süzgeci, tek ana iş (tekrar) ve
// ayrıntı sayfası (docs/mobil-ux-plan.md §6.2). Sorgu diske yazılmaz (imzalı
// adresler): çevrimdışında "yükleniyor"da takılmaz.
const mistake = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  exam_tag: 'TYT',
  status: 'review',
  subject: 'TYT Matematik',
  topic: 'Türev',
  reason: 'bilgi_eksik',
  source: null,
  page_ref: null,
  box: 2,
  next_review_on: '2026-12-26',
  student_answer: null,
  correct_answer: null,
  solution_note: null,
  teacher_note: null,
  question_photo_path: null,
  solution_photo_path: null,
  questionPhotoUrl: null,
  solutionPhotoUrl: null,
  ...over,
})
let mockQ: Record<string, unknown>
const mockArchive = jest.fn()
const mockRemove = jest.fn()
const mockPush = jest.fn()
jest.mock('@/student/mistake-queries', () => ({
  useMistakes: () => mockQ,
  useArchiveMistake: () => ({ mutate: mockArchive }),
  useDeleteMistake: () => ({ mutate: mockRemove }),
}))
jest.mock('@/student/outbox-banner', () => ({ OutboxBanner: () => null }))
jest.mock('@iz/shared/homework-status', () => ({ ...jest.requireActual('@iz/shared/homework-status'), todayDateString: () => '2026-12-23' }))
jest.mock('expo-router', () => ({ router: { push: (r: unknown) => mockPush(r) } }))
import MistakeNotebook from '@/app/(student)/(student-tabs)/hata-defteri'

const base = { isPending: false, isError: false, isRefetching: false, fetchStatus: 'idle', refetch: jest.fn() }
const show = (mistakes: unknown[], logs: unknown[] = []) => {
  mockQ = { ...base, data: { mistakes, reviews: [], logs, targets: { dailyQuestions: 100, dailyReviews: 20 } } }
  return render(<MistakeNotebook />)
}
beforeEach(() => jest.clearAllMocks())

test('ızgara konu ve dersi söyler; arşivli kayıt yok', async () => {
  await show([mistake('a'), mistake('b', { topic: 'Limit', status: 'archived' }), mistake('c', { topic: null, status: 'learned', next_review_on: null })])
  expect(screen.getByRole('button', { name: 'Türev, TYT Matematik. Sıradaki tekrar 26 Aralık Cumartesi. Ayrıntıyı aç' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'TYT Matematik. Öğrenildi. Ayrıntıyı aç' })).toBeTruthy()
  expect(screen.queryByText('Limit')).toBeNull()
})

test('tekrar günü gelen varsa ekranın ana işi tekrar', async () => {
  await show([mistake('a', { next_review_on: '2026-12-20' }), mistake('b', { next_review_on: '2026-12-23' }), mistake('c')])
  expect(screen.getByLabelText(/^2 hatanın tekrar günü geldi/)).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: 'Tekrara başla' }))
  expect(mockPush).toHaveBeenCalledWith('/hata-tekrar')
})

test('bugün tekrar yoksa sıradaki gün yazar', async () => {
  await show([mistake('a'), mistake('b')])
  expect(screen.queryByRole('button', { name: 'Tekrara başla' })).toBeNull()
  expect(screen.getByText('Bugün tekrarın yok. Sıradaki 26 Aralık Cumartesi, 2 hata.')).toBeTruthy()
})

test('ders süzgeci: sayılı seçenekler, seçilen dersin kayıtları', async () => {
  await show([mistake('a'), mistake('b', { topic: 'Limit' }), mistake('c', { subject: 'TYT Fizik', topic: 'Optik' })])
  const filter = screen.getByLabelText('Ders')
  expect(within(filter).getAllByRole('radio').map(r => r.props.accessibilityLabel)).toEqual(['Tümü, 3 kayıt', 'TYT Matematik, 2 kayıt', 'TYT Fizik, 1 kayıt'])
  await fireEvent.press(screen.getByRole('radio', { name: 'TYT Fizik, 1 kayıt' }))
  expect(screen.getByText('Optik')).toBeTruthy()
  expect(screen.queryByText('Türev')).toBeNull()
  await fireEvent.press(screen.getByRole('radio', { name: 'Tümü, 3 kayıt' }))
  expect(screen.getByText('Türev')).toBeTruthy()
})

test('tek ders varsa süzgeç yok', async () => {
  await show([mistake('a'), mistake('b')])
  expect(screen.queryByLabelText('Ders')).toBeNull()
  expect(screen.queryByRole('radio')).toBeNull()
})

test('ayrıntı: cevaplar, kaynak, neden, öğretmenin notu; arşive taşıyınca kapanır', async () => {
  await show([mistake('a', { source: 'Limit Kitabı', page_ref: 's. 42', student_answer: 'B', correct_answer: 'D', solution_note: 'Paydayı eşitle', teacher_note: 'Tanım aralığına bak' })])
  await fireEvent.press(screen.getByRole('button', { name: /^Türev/ }))
  const sheet = within(screen.getByTestId('sayfa'))
  expect(sheet.getByText('TYT Matematik · Bilgi eksik · Limit Kitabı · s. 42')).toBeTruthy()
  expect(sheet.getByText('Senin cevabın B, doğrusu D')).toBeTruthy()
  expect(sheet.getByText('Paydayı eşitle')).toBeTruthy()
  expect(sheet.getByText('Tanım aralığına bak')).toBeTruthy()
  expect(sheet.getByText('Tekrar adımı 2/5 · sıradaki 26 Aralık Cumartesi')).toBeTruthy()
  await fireEvent.press(sheet.getByRole('button', { name: /^Arşive taşı/ }))
  expect(mockArchive).toHaveBeenCalledWith('a')
})

test('silmek sorar: arşiv geri alınabilir, silme alınamaz', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  await show([mistake('a')])
  await fireEvent.press(screen.getByRole('button', { name: /^Türev/ }))
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydı sil' }))
  expect(mockRemove).not.toHaveBeenCalled()
  const buttons = alert.mock.calls[0][2]!
  await act(async () => buttons.find(b => b.text === 'Sil')!.onPress!())
  expect(mockRemove).toHaveBeenCalledWith('a')
})

test('hata ekle ve soru takibi', async () => {
  await show([mistake('a')], [{ log_date: '2026-12-23', correct: 30, wrong: 8, blank: 2, penalty_divisor: 4 }])
  await fireEvent.press(screen.getByRole('button', { name: 'Hata ekle' }))
  expect(mockPush).toHaveBeenLastCalledWith('/hata-yeni')
  await fireEvent.press(screen.getByRole('button', { name: /^Soru Takibim. Bugün 40 soru · net 28/ }))
  expect(mockPush).toHaveBeenLastCalledWith('/soru')
})

test('çevrimdışında takılmaz: bağlantı yok', async () => {
  mockQ = { ...base, isPending: true, fetchStatus: 'paused', data: undefined }
  await render(<MistakeNotebook />)
  expect(screen.getByText('Bağlantı yok')).toBeTruthy()
  expect(screen.getByText(/Hata Defterin internet gelince yüklenecek/)).toBeTruthy()
})

test('boş defter: tek cümle, tek düğme', async () => {
  await show([])
  expect(screen.getByText('Henüz kayıt yok')).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: 'Hata ekle' }))
  expect(mockPush).toHaveBeenCalledWith('/hata-yeni')
})
