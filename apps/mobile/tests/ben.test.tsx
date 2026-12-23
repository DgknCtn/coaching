import { fireEvent, render, screen } from '@testing-library/react-native'

// "Ben" (docs/mobil-ux-plan.md §6.2): iz, palamut, son 8 hafta, sınava kalan gün.
const mockPush = jest.fn()
jest.mock('expo-router', () => ({ router: { push: (r: unknown) => mockPush(r) } }))
let mockProgress: Record<string, unknown>
let mockExam: string | null
jest.mock('@/student/progress-queries', () => ({ useStudentProgress: () => mockProgress }))
jest.mock('@/student/use-student', () => ({ useStudent: () => ({ data: { fullName: 'Ada Yıldız', examType: mockExam } }) }))
jest.mock('@iz/shared/exam-dates', () => ({ knownExamCountdown: (t: string | null) => (t ? { label: 'YKS 2027', days: t === 'BUGÜN' ? 0 : 178 } : null) }))
jest.mock('@/features/inbox', () => ({ useInbox: () => ({ data: [] }), unreadCount: () => 2 }))
import Me from '@/app/(student)/(student-tabs)/profil'

const base = { isPending: false, isError: false, isRefetching: false, fetchStatus: 'idle', refetch: jest.fn() }
const weeks = [0, 3, 5, 14, 2, 8, 9, 6].map((delivered, i) => ({ startsOn: `2026-11-0${i + 1}`, delivered }))
const show = (streak: { current: number; longest: number }, acorns = 47) => {
  mockProgress = { ...base, data: { streak, acorns, deliveredToday: 0, weeks } }
  return render(<Me />)
}
beforeEach(() => {
  mockPush.mockClear()
  mockExam = 'YKS'
})

test('iz, en uzun iz, palamut, son 8 hafta ve sınava kalan gün', async () => {
  await show({ current: 5, longest: 12 })
  expect(screen.getByRole('header', { name: 'Ada Yıldız' })).toBeTruthy()
  expect(screen.getByText('YKS 2027 · 178 gün kaldı')).toBeTruthy()
  expect(screen.getByText('5 günlük iz')).toBeTruthy()
  expect(screen.getByText('En uzun izin 12 gün')).toBeTruthy()
  expect(screen.getByText('47 palamut')).toBeTruthy()
  expect(screen.getByText('Bu hafta 6 çalışma')).toBeTruthy()
  expect(screen.getByLabelText('Son 8 haftada biten çalışma: 0, 3, 5, 14, 2, 8, 9, 6')).toBeTruthy()
})

test('iz bozulunca kayıp dili yok', async () => {
  await show({ current: 0, longest: 12 })
  expect(screen.getByText('Yeni bir iz başlıyor')).toBeTruthy()
  expect(screen.getByText('En uzun izin 12 gün')).toBeTruthy()
})

test('hiç çalışma bitmediyse grafik yerine ilk adım', async () => {
  await show({ current: 0, longest: 0 }, 0)
  expect(screen.getByText('İlk çalışmanı bitirince izin burada başlar.')).toBeTruthy()
  expect(screen.queryByLabelText(/^Son 8 haftada/)).toBeNull()
})

test('sınav tarihi bilinmiyorsa söz edilmez; sınav günü "bugün"', async () => {
  mockExam = null
  await show({ current: 1, longest: 1 })
  expect(screen.queryByText(/kaldı/)).toBeNull()
  mockExam = 'BUGÜN'
  await screen.rerender(<Me />)
  expect(screen.getByText('YKS 2027 bugün')).toBeTruthy()
})

test('bildirimler ve hesap ayrı sayfada', async () => {
  await show({ current: 1, longest: 1 })
  await fireEvent.press(screen.getByRole('button', { name: /^Bildirimler. 2 yeni/ }))
  expect(mockPush).toHaveBeenLastCalledWith('/bildirimler')
  await fireEvent.press(screen.getByRole('button', { name: /^Hesap ve ayarlar/ }))
  expect(mockPush).toHaveBeenLastCalledWith('/hesap')
})
