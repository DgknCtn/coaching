import { Alert } from 'react-native'
import { act, fireEvent, render, screen } from '@testing-library/react-native'

const mockOutcome = jest.fn()
const mockReschedule = jest.fn()
const mockMoveDue = jest.fn()
const mockDelete = jest.fn()
const session = (extra: Record<string, unknown> = {}) => ({
  id: 's1',
  studentId: 'st',
  studentName: 'Ayşe Kaya',
  at: '2026-12-01T10:00:00Z',
  plannedAt: '2026-12-01T10:00:00Z',
  status: 'planlandi',
  durationMinutes: 60,
  note: null,
  kind: 'ders',
  isExtra: false,
  source: 'takvim',
  ...extra,
})
let mockData = [session()]
jest.mock('@/teacher/session-queries', () => ({
  useWeekSessions: () => ({ isPending: false, isError: false, isRefetching: false, refetch: jest.fn(), data: mockData }),
  useSessionOutcome: () => ({ mutate: mockOutcome, isPending: false }),
  useReschedule: () => ({ mutate: mockReschedule, isPending: false }),
  useMoveFlowDue: () => ({ mutate: mockMoveDue, isPending: false }),
  useDeleteAdhoc: () => ({ mutate: mockDelete, isPending: false }),
}))
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }))
import Calendar from '@/app/(teacher)/(teacher-tabs)/takvim'

beforeEach(() => {
  jest.clearAllMocks()
  mockData = [session()]
})

test('görüşmeyi yapıldı olarak işaretler; iptal nedeni isteğe bağlı', async () => {
  await render(<Calendar />)
  await fireEvent.press(screen.getByText('Ayşe Kaya'))
  await fireEvent.press(screen.getByRole('button', { name: 'Yapıldı' }))
  expect(mockOutcome).toHaveBeenCalledWith({ studentId: 'st', sessionId: 's1', status: 'yapildi', reason: undefined }, expect.anything())
  await fireEvent.press(screen.getByRole('button', { name: 'İptal' }))
  await fireEvent.changeText(screen.getByLabelText('İptal nedeni (isteğe bağlı)'), 'Öğrenci hasta')
  await fireEvent.press(screen.getByRole('button', { name: 'İptal et' }))
  expect(mockOutcome).toHaveBeenLastCalledWith({ studentId: 'st', sessionId: 's1', status: 'iptal', reason: 'Öğrenci hasta' }, expect.anything())
})

test('tarihi değiştir: İstanbul saatiyle dolar, kaydedince ana temas sorusu sorulur, evet → teslim taşınır', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  await render(<Calendar />)
  await fireEvent.press(screen.getByText('Ayşe Kaya'))
  await fireEvent.press(screen.getByRole('button', { name: 'Tarihi değiştir' }))
  // 10:00Z = 13:00 İstanbul
  expect(screen.getByLabelText('Saat').props.value).toBe('13:00')
  await fireEvent.changeText(screen.getByLabelText('Saat'), '15:30')
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }))
  expect(mockReschedule).toHaveBeenCalledWith(
    { studentId: 'st', sessionId: 's1', newAtIso: '2026-12-01T12:30:00.000Z', note: '' },
    expect.anything()
  )
  // Sunucu "sor" dedi → onay penceresi; teslim kendiliğinden TAŞINMAZ.
  const onSuccess = mockReschedule.mock.calls[0][1].onSuccess
  await act(async () =>
    onSuccess({ success: true, moveDue: { kind: 'ask', flowId: 'f1', currentDueAt: '2026-12-01T09:00:00Z', proposedDueAt: '2026-12-01T12:30:00Z' } })
  )
  expect(mockMoveDue).not.toHaveBeenCalled()
  const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[]
  buttons.find(b => b.text === 'Taşı')!.onPress!()
  expect(mockMoveDue).toHaveBeenCalledWith({ studentId: 'st', flowId: 'f1', dueAtIso: '2026-12-01T12:30:00Z' })
  alert.mockRestore()
})

test('sil yalnız elle eklenmiş planlı oturumda görünür', async () => {
  await render(<Calendar />)
  await fireEvent.press(screen.getByText('Ayşe Kaya'))
  expect(screen.queryByRole('button', { name: 'Sil' })).toBeNull()

  mockData = [session({ source: 'elle', isExtra: true })]
  await render(<Calendar />)
  expect(screen.getByText(/Ek ders/)).toBeTruthy()
  await fireEvent.press(screen.getByText('Ayşe Kaya'))
  expect(screen.getByRole('button', { name: 'Sil' })).toBeTruthy()
})
