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

import { useAddPersonal, useCompleteCard, useTogglePersonal } from '@/student/haftam-queries'

const KEY = ['student', 'haftam', 'stu-1']
const view = () => ({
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
