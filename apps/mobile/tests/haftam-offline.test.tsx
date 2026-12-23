import { act, renderHook, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

// P4c: Haftam yazımları giden kutusundan. Çevrimdışında eklenen madde
// ekranda HEMEN görünür; sunucu reddederse geri alınır ve "tamam" denmez.
const mockEnqueue = jest.fn()
jest.mock('@/student/outbox-sync', () => {
  const actual = jest.requireActual('@/student/outbox-sync')
  return { ...actual, enqueueAndFlush: (op: unknown) => mockEnqueue(op) }
})
jest.mock('@/student/use-student', () => ({ useStudent: () => ({ data: { studentId: 'stu-1', workspaceId: 'w-1' } }) }))
const mockToast = { success: jest.fn(), error: jest.fn() }
jest.mock('@/ui/toast', () => ({
  toast: { success: (m: string) => mockToast.success(m), error: (m: string) => mockToast.error(m) },
}))
jest.mock('@/lib/supabase', () => ({ supabase: {} }))
let mockSeq = 0
jest.mock('expo-crypto', () => ({ randomUUID: () => `eeeeeeee-eeee-4eee-8eee-${String(++mockSeq).padStart(12, '0')}` }))

import type { HaftamView } from '@iz/shared/loaders/haftam'
import type { StudentProgress } from '@iz/shared/loaders/student-progress'
import { useAddPersonal, useCompleteCard, useTogglePersonal } from '@/student/haftam-queries'
import { weekCard } from './helpers-week'

const KEY = ['student', 'haftam', 'stu-1']
const view = () => ({
  today: '2026-12-17',
  trail: [],
  unplanned: [],
  poolTasks: [],
  days: [{ date: '2026-12-17', weekday: 4, delivered: 0, planned: 0, cards: [], dayNote: null, personalItems: [{ id: 'p1', title: 'Kelime', done: false }] }],
})

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  qc.setQueryData(KEY, view())
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  return { qc, wrapper }
}
const items = (qc: QueryClient) => (qc.getQueryData(KEY) as ReturnType<typeof view>).days[0].personalItems

beforeEach(() => jest.clearAllMocks())

test('çevrimdışı: madde hemen görünür, cihaz kimliğiyle kuyruğa yazılır, "internet gelince" denir', async () => {
  mockEnqueue.mockResolvedValue(true) // kuyrukta kaldı
  const { qc, wrapper } = setup()
  const { result } = await renderHook(() => useAddPersonal(), { wrapper })
  await act(async () => result.current.mutate({ date: '2026-12-17', title: 'Paragraf 20 soru' }))
  await waitFor(() => expect(mockToast.success).toHaveBeenCalledWith('Bağlantı yok; internet gelince kaydedilecek.'))
  const added = items(qc).find(i => i.title === 'Paragraf 20 soru')!
  expect(added).toMatchObject({ done: false })
  const op = mockEnqueue.mock.calls[0][0]
  expect(op).toMatchObject({ kind: 'haftam', owner: 'stu-1', workspaceId: 'w-1', action: { fn: 'addPersonalItem', itemId: added.id, date: '2026-12-17' } })
})

test('"Bitirdim" ortak cümleyle aynı sözü kullanır: gönderildi (onay öğretmenin)', async () => {
  mockEnqueue.mockResolvedValue(false)
  const { wrapper } = setup()
  const { result } = await renderHook(() => useCompleteCard(), { wrapper })
  await act(async () => result.current.mutate({ ids: ['i1', 'i2', 'i3'], label: 'Türev, test 1–3' }))
  await waitFor(() => expect(mockToast.success).toHaveBeenCalledWith('3 çalışma öğretmenine gönderildi.'))
  expect(mockEnqueue.mock.calls[0][0]).toMatchObject({ kind: 'submitWork', ids: ['i1', 'i2', 'i3'] })
})

test('sunucu reddi: iyimser değişiklik geri alınır, hata gösterilir, başarı mesajı yok', async () => {
  const { RejectedError } = jest.requireActual('@/student/outbox-sync')
  mockEnqueue.mockRejectedValue(new RejectedError('Bu gün aktif haftanın dışında.'))
  const { qc, wrapper } = setup()
  const { result } = await renderHook(() => useTogglePersonal(), { wrapper })
  await act(async () => result.current.mutate({ id: 'p1', done: true }))
  await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith('Bu gün aktif haftanın dışında.'))
  expect(items(qc)[0].done).toBe(false)
  expect(mockToast.success).not.toHaveBeenCalled()
})

// "Bitti" beklemez: kart, iz ve palamut dokunuşla ilerler; kayıt arkadan gelir.
describe('iyimser "Bitti"', () => {
  const PROGRESS = ['student', 'progress', 'stu-1']
  function week() {
    const s = setup()
    s.qc.setQueryData(KEY, {
      today: '2026-12-01',
      total: 2,
      delivered: 0,
      remaining: 2,
      days: [{ date: '2026-12-01', weekday: 2, delivered: 0, planned: 2, cards: [weekCard()], tasks: [], dayNote: null, personalItems: [] }],
      trail: [{ date: '2026-12-01', total: 2, done: 0 }],
      unplanned: [],
      poolTasks: [],
    })
    s.qc.setQueryData(PROGRESS, { streak: { current: 4, longest: 9 }, acorns: 10, deliveredToday: false, weeks: [{ startsOn: '2026-11-30', delivered: 3 }] })
    const view = () => s.qc.getQueryData<HaftamView>(KEY)!
    const progress = () => s.qc.getQueryData<StudentProgress>(PROGRESS)!
    return { ...s, view, progress }
  }

  test('sunucu yanıtı gelmeden kart biter, palamut ve seri artar; ekranın kendi gösterimi varsa bildirim çıkmaz', async () => {
    let send!: (queued: boolean) => void
    mockEnqueue.mockReturnValue(new Promise<boolean>(r => (send = r)))
    const { wrapper, view, progress } = week()
    const { result } = await renderHook(() => useCompleteCard({ quiet: true }), { wrapper })
    await act(async () => result.current.mutate({ ids: ['1', '2'], label: 'Limit' }))
    await waitFor(() => expect(view().days[0].cards[0].submitted).toBe(true))
    expect(view().trail[0].done).toBe(2)
    expect(progress()).toMatchObject({ acorns: 12, streak: { current: 5, longest: 9 } })
    await act(async () => send(false))
    expect(mockToast.success).not.toHaveBeenCalled()
  })

  test('sunucu reddederse kart da palamut da geri döner', async () => {
    mockEnqueue.mockRejectedValue(new Error('Bu çalışma kapatıldı.'))
    const { wrapper, view, progress } = week()
    const { result } = await renderHook(() => useCompleteCard({ quiet: true }), { wrapper })
    await act(async () => result.current.mutate({ ids: ['1', '2'], label: 'Limit' }))
    await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith('Bu çalışma kapatıldı.'))
    expect(view().days[0].cards[0].submitted).toBe(false)
    expect(progress().acorns).toBe(10)
  })
})

