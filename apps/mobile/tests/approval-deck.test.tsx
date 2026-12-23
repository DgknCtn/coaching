import { act, fireEvent, render, screen, within } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { createGestureController, getByGestureTestId } from 'react-native-gesture-handler/jest-utils'

// Onay destesi (docs/mobil-ux-plan.md §6.1): sağa onayla, sola geri gönder,
// 5 sn "Geri al". Karar bu süre dolunca sunucuya gider.
const mockApprove = jest.fn(async (..._a: unknown[]): Promise<unknown> => ({ success: true, approved: 2 }))
const mockReject = jest.fn(async (..._a: unknown[]): Promise<unknown> => ({ success: true, returned: 2, failed: 0 }))
jest.mock('@/lib/supabase', () => ({ supabase: 'db' }))
jest.mock('@/teacher/use-teacher', () => ({ useTeacher: () => ({ workspaceId: 'w' }) }))
jest.mock('@iz/shared/services/teacher-approvals', () => ({ approveSelected: (...a: unknown[]) => mockApprove(...a), rejectSelected: (...a: unknown[]) => mockReject(...a) }))
const mockToast = { error: jest.fn(), undo: jest.fn() }
jest.mock('@/ui/toast', () => ({ ToastHost: () => null, toast: { error: (m: string) => mockToast.error(m), undo: (m: string, f: () => void) => mockToast.undo(m, f) } }))
import { ApprovalDeck } from '@/teacher/approval-deck'

const group = (n: number) => ({
  key: `k${n}`, batchTitle: null, dueDate: '2026-12-01', studentId: `s${n}`, studentName: `Öğrenci ${n}`, bookTitle: 'Limit', trackingMode: 'test', what: `Türev, test ${n}`, submittedAt: '2026-12-21T10:00:00Z', count: 2,
  items: [1, 2].map(i => ({ id: `i${n}${i}`, sectionTitle: 'Türev', sectionOrderIndex: 1, unitTitle: `Test ${i}`, unitOrderIndex: i, submittedAt: null, studiedOn: null })),
})
const wrapper = ({ children }: { children: ReactNode }) => (
  <GestureHandlerRootView>
    <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
  </GestureHandlerRootView>
)
const show = (...ns: number[]) => render(<ApprovalDeck groups={ns.map(group)} />, { wrapper })
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }))
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms))

beforeAll(() => jest.useFakeTimers())
afterAll(() => jest.useRealTimers())
beforeEach(() => jest.clearAllMocks())

test('onayla: sıradaki kart hemen gelir, karar 5 sn sonra gider', async () => {
  await show(1, 2)
  expect(screen.getByText('2 teslim')).toBeTruthy()
  await press('Onayla')
  await wait(300)
  expect(screen.getByText('Öğrenci 2')).toBeTruthy()
  expect(mockToast.undo).toHaveBeenCalledWith('Öğrenci 1 onaylandı.', expect.any(Function))
  expect(mockApprove).not.toHaveBeenCalled()
  await wait(5500)
  expect(mockApprove).toHaveBeenCalledWith('db', ['i11', 'i12'])
})

test('geri al: sunucuya hiçbir şey gitmez, kart döner', async () => {
  await show(1, 2)
  await press('Onayla')
  await wait(300)
  await act(async () => mockToast.undo.mock.calls[0][1]())
  expect(screen.getByText('Öğrenci 1')).toBeTruthy()
  await wait(6000)
  expect(mockApprove).not.toHaveBeenCalled()
})

test('sonraki karar öncekini hemen gönderir; ekran kapanınca bekleyen de gider', async () => {
  const view = await show(1, 2)
  await press('Onayla')
  await wait(300)
  await press('Onayla')
  await wait(300)
  expect(mockApprove).toHaveBeenCalledTimes(1)
  // Gönderilen teslim yenilenen listeden düşer.
  await view.rerender(<ApprovalDeck groups={[group(2)]} />)
  expect(screen.getByText('Hepsi tamam')).toBeTruthy()
  await view.unmount()
  expect(mockApprove).toHaveBeenLastCalledWith('db', ['i21', 'i22'])
})

test('geri gönder: hazır not ya da kendi notu; vazgeçince kart kalır', async () => {
  await show(1)
  await press('Geri gönder')
  expect(mockReject).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole('button', { name: 'Eksik kalan yer var' }))
  expect(screen.getByLabelText(/^Not/).props.value).toBe('Eksik kalan yer var')
  await fireEvent.press(within(screen.getByTestId('sayfa')).getByRole('button', { name: 'Geri gönder' }))
  await wait(600)
  expect(screen.getByText('Hepsi tamam')).toBeTruthy()
  await wait(5500)
  expect(mockReject).toHaveBeenCalledWith('db', 'w', ['i11', 'i12'], 'Eksik kalan yer var')
})

test('sağa kaydırma onaylar, sola kaydırma not sorar', async () => {
  await show(1)
  const swipe = async (x: number) => {
    const pan = createGestureController(getByGestureTestId('onay-kaydir'))
    await act(async () => {
      pan.begin()
      pan.activate({ translationX: 0, velocityX: 0 })
      pan.update({ translationX: x, velocityX: 0 })
      pan.end({ translationX: x, velocityX: 0 })
    })
    await wait(300)
  }
  await swipe(-400)
  expect(screen.getByTestId('sayfa')).toBeTruthy()
  await press('Kapat')
  await wait(600)
  await swipe(400)
  expect(mockToast.undo).toHaveBeenCalledWith('Öğrenci 1 onaylandı.', expect.any(Function))
})

test('kaydedilemezse kart döner', async () => {
  mockApprove.mockResolvedValueOnce({ error: 'Bağlantı yok' })
  await show(1)
  await press('Onayla')
  await wait(6000)
  expect(mockToast.error).toHaveBeenCalledWith('Bağlantı yok')
  expect(screen.getByText('Öğrenci 1')).toBeTruthy()
})

test('geri gönderilen çalışma yeniden teslim edilince yine görünür', async () => {
  const view = await show(1)
  await press('Onayla')
  await wait(6000)
  await view.rerender(<ApprovalDeck groups={[group(1)]} />)
  expect(screen.getByText('Öğrenci 1')).toBeTruthy()
})
