import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'

import type { StudentBatch } from '@iz/shared/loaders/student-homework'
import { weekCard, weekDays, weekWork } from './helpers-week'

let mockView: unknown = null
let mockHomework: { batches: StudentBatch[]; activeFlowId: string | null } = { batches: [], activeFlowId: null }
let mockDue = 0
let mockProgress: unknown
const mockComplete = jest.fn()
jest.mock('@/student/haftam-queries', () => {
  const idle = () => ({ mutate: jest.fn(), isPending: false })
  return {
    useHaftam: () => ({ data: mockView, isPending: false, isError: false, refetch: jest.fn() }),
    useCompleteCard: () => ({ mutate: mockComplete, isPending: false }),
    useUndoCard: idle,
    useMoveCard: idle,
    useMoveTask: idle,
    useItemNote: idle,
    useTaskDone: idle,
    useChecklistItem: idle,
    useTaskMinutes: idle,
    useDeleteOwnTask: idle,
    useAddOwnTask: idle,
    useAddPersonal: idle,
    useTogglePersonal: idle,
    useDeletePersonal: idle,
    useDayNote: idle,
  }
})
jest.mock('@/student/homework-queries', () => ({ useStudentHomework: () => ({ data: mockHomework, refetch: jest.fn() }) }))
jest.mock('@/student/progress-queries', () => ({ useStudentProgress: () => ({ data: mockProgress, refetch: jest.fn() }) }))
jest.mock('@/student/mistake-queries', () => ({ useDueMistakes: () => ({ data: mockDue, refetch: jest.fn() }) }))
jest.mock('@/student/focus-queries', () => ({
  useFocusReport: () => ({ data: undefined }),
  useRecordFocus: () => ({ mutate: jest.fn() }),
  useDeleteFocus: () => ({ mutate: jest.fn() }),
}))
jest.mock('@/student/outbox-sync', () => ({ usePendingWorkIds: () => new Set() }))
jest.mock('@/student/outbox-banner', () => ({ OutboxBanner: () => null }))
jest.mock('@/student/use-student', () => ({ useStudent: () => ({ data: { studentId: 's1', workspaceId: 'w1', fullName: 'Ada Yıldız' } }) }))
jest.mock('@/student/intro-card', () => ({ useIntro: () => null }))
const mockPush = jest.fn()
jest.mock('expo-router', () => ({ router: { push: (r: unknown) => mockPush(r) } }))
import Haftam from '@/app/(student)/(student-tabs)/haftam'

const week = (extra: Record<string, unknown> = {}) => ({
  today: '2026-12-01',
  dueText: '5 gün kaldı · 6 Aralık Pazar 20.00',
  total: 6,
  delivered: 1,
  remaining: 5,
  distribution: { planned: 6, total: 6, unplanned: 0, phrase: '' },
  pace: { startingPerDay: 1, requiredPerDay: 1.4, band: 'good' },
  days: weekDays,
  trail: weekDays.map(d => ({ date: d.date, total: 2, done: 0 })),
  unplanned: [],
  poolTasks: [],
  taskSummary: { teacherDone: 0, teacherTotal: 0 },
  courses: [],
  ...extra,
})
const day = (cards: unknown[], i = 0) => ({ ...weekDays[i], planned: cards.length, cards })
const named = (title: string, id: string, extra: Record<string, unknown> = {}) => weekCard({ key: id, bookTitle: title, works: [weekWork(id)], ...extra })
/** Kartların ekrandaki sırası. */
const order = () => screen.getAllByRole('button', { name: /Ayrıntıyı aç/ }).map(b => String(b.props.accessibilityLabel).split('. ')[1].split(',')[0])

const batch = (status: string): StudentBatch => ({
  id: 'odev',
  title: 'Biyoloji',
  description: null,
  due_date: '2020-01-01',
  status: 'active',
  weekly_flow_id: null,
  homework_items: [9, 10].map(no => ({
    id: String(no),
    status,
    completed_at: null,
    teacher_note: null,
    rejected_at: null,
    submitted_at: null,
    book_id: 'k1',
    books: { title: 'Biyoloji', subject: null, tracking_mode: 'page' },
    book_sections: { id: 'b1', title: 'Sinir Sistemi', order_index: 1 },
    book_tests: { id: `t${no}`, title: `${no}. sayfa`, order_index: no, page_start: no },
  })),
})

beforeEach(async () => {
  jest.clearAllMocks()
  await AsyncStorage.clear()
  mockView = null
  mockHomework = { batches: [], activeFlowId: null }
  mockDue = 0
  mockProgress = { streak: { current: 4, longest: 9 }, acorns: 12, deliveredToday: false, weeks: [] }
})

// Haftam açık ödevi gizlemez (web-ux-plan O1): hafta açılmamışken teslim
// bekleyen ödev varsa "çalışma haftan yok" denmez.
test('hafta açılmamış ama ödev varsa ödevi gösterir', async () => {
  mockHomework = { batches: [batch('pending')], activeFlowId: null }
  await render(<Haftam />)
  expect(screen.getByText('Haftaya bağlı olmayan ödevler')).toBeTruthy()
  expect(screen.getByText('Sinir Sistemi, sayfa 9–10')).toBeTruthy()
  expect(screen.queryByText('Şu an açık bir çalışma haftan yok')).toBeNull()
})

test('ödev de yoksa boş durum', async () => {
  mockHomework = { batches: [batch('completed')], activeFlowId: null }
  await render(<Haftam />)
  expect(screen.getByText('Şu an açık bir çalışma haftan yok')).toBeTruthy()
  expect(screen.queryByText('Haftaya bağlı olmayan ödevler')).toBeNull()
})

// docs/mobil-ux-plan.md §6.2: yalnız seçili gün, tek ana iş.
describe('seçili gün', () => {
  test('sıradaki iş başta, bitenler altta; başka günün işi görünmez', async () => {
    mockView = week({ days: [day([named('Biten', '1', { submitted: true }), named('İlk', '2'), named('Sonraki', '3')]), day([named('Yarınki', '4')], 1)] })
    await render(<Haftam />)
    expect(screen.getByRole('header', { name: 'Haftanın izi' })).toBeTruthy()
    expect(order()).toEqual(['İlk', 'Sonraki', 'Biten'])
    expect(screen.getByText('1/3')).toBeTruthy()
  })

  test('izde güne dokununca liste o güne geçer', async () => {
    mockView = week({ days: [day([named('Bugünkü', '1')]), day([named('Yarınki', '4')], 1)] })
    await render(<Haftam />)
    expect(screen.getByRole('header', { name: 'Bugün' })).toBeTruthy()
    await fireEvent.press(screen.getByRole('button', { name: /^Çarşamba/ }))
    expect(screen.getByRole('header', { name: 'Çarşamba' })).toBeTruthy()
    expect(order()).toEqual(['Yarınki'])
  })

  test('bugüne iş konmadıysa haftanın ilk işi önde: ilk çalışma tek dokunuşta biter', async () => {
    mockView = week({ days: [day([]), day([], 1)], unplanned: [named('Günsüz bir', '5'), named('Günsüz iki', '6')] })
    await render(<Haftam />)
    expect(order()).toEqual(['Günsüz bir'])
    await fireEvent.press(screen.getByRole('checkbox'))
    expect(mockComplete.mock.calls[0][0]).toMatchObject({ ids: ['5'] })
  })
})

test('"+" açık olan güne ekler; geçmiş güne çalışma konmaz', async () => {
  mockView = week({ today: '2026-12-02', days: [day([]), day([], 1)], courses: [{ id: 'c', name: 'Matematik' }] })
  await render(<Haftam />)
  await fireEvent.press(screen.getByRole('button', { name: /^Bugün için .* ekle$/ }))
  expect(screen.getByRole('header', { name: 'Bugün için ekle' })).toBeTruthy()
  expect(screen.getByLabelText('Ne çalışacaksın?')).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: 'Kapat' }))
  await fireEvent.press(screen.getByRole('button', { name: /^Salı/ }))
  await fireEvent.press(screen.getByRole('button', { name: /^Salı için .* ekle$/ }))
  expect(screen.getByRole('header', { name: 'Salı için ekle' })).toBeTruthy()
  expect(screen.queryByLabelText('Ne çalışacaksın?')).toBeNull()
  expect(screen.getByLabelText('Kendine not')).toBeTruthy()
})

describe('tek satırlar', () => {
  test('planlanmamışlar tek satır; dokununca yerleştirme sayfası', async () => {
    mockView = week({ days: [day([named('Bugünkü', '1')]), day([], 1)], unplanned: [weekCard({ key: 'x' }), named('Günsüz iki', '6')] })
    await render(<Haftam />)
    expect(screen.queryByText('Günsüz iki')).toBeNull()
    await fireEvent.press(screen.getByRole('button', { name: /Planlanmamış 3 çalışma/ }))
    expect(screen.getByText('Günsüz iki')).toBeTruthy()
  })

  test('tekrar günü gelen hatalar tek satır; yoksa satır da yok', async () => {
    mockView = week()
    mockDue = 3
    const { rerender } = await render(<Haftam />)
    await fireEvent.press(screen.getByRole('button', { name: /Tekrar günü gelen 3 hata/ }))
    expect(mockPush).toHaveBeenCalledWith('/hata-tekrar')
    mockDue = 0
    await rerender(<Haftam />)
    expect(screen.queryByText(/Tekrar günü gelen/)).toBeNull()
  })

  test('sayaç toplam palamudu söyler', async () => {
    mockView = week()
    await render(<Haftam />)
    await fireEvent.press(screen.getByRole('button', { name: '12 palamut. İlerlemeni aç' }))
    expect(mockPush).toHaveBeenCalledWith('/profil')
  })
})

describe('gün bitti', () => {
  const finish = async (rerender: (el: React.ReactElement) => Promise<void> | void) => {
    await fireEvent.press(screen.getAllByRole('checkbox')[0])
    const [, { onSuccess }] = mockComplete.mock.calls.at(-1)!
    // İyimser görünüm: kart ve seri dokunuşla ilerlemiştir.
    mockView = week({ days: [day([named('Tek iş', '1', { submitted: true })]), day([], 1)] })
    mockProgress = { streak: { current: 5, longest: 9 }, acorns: 13, deliveredToday: true, weeks: [] }
    await rerender(<Haftam />)
    await act(async () => onSuccess())
  }

  test('günün son işi bitince bir kez kutlanır; aynı gün ikinci kez kutlanmaz', async () => {
    mockView = week({ days: [day([named('Tek iş', '1')]), day([], 1)] })
    const { rerender } = await render(<Haftam />)
    await finish(rerender)
    await waitFor(() => expect(screen.getByRole('header', { name: 'Bugünün işi bitti' })).toBeTruthy())
    expect(screen.getByText('1 çalışma tamam. 5 günlük izin sürüyor.')).toBeTruthy()
    await fireEvent.press(screen.getByRole('button', { name: 'Devam' }))
    mockView = week({ days: [day([named('Tek iş', '1')]), day([], 1)] })
    await rerender(<Haftam />)
    await finish(rerender)
    expect(screen.queryByRole('header', { name: 'Bugünün işi bitti' })).toBeNull()
  })

  test('açılışta zaten bitmiş gün kutlanmaz', async () => {
    mockView = week({ days: [day([named('Tek iş', '1', { submitted: true })]), day([], 1)] })
    await render(<Haftam />)
    expect(screen.queryByRole('header', { name: 'Bugünün işi bitti' })).toBeNull()
  })
})
