import { fireEvent, render, screen } from '@testing-library/react-native'

const mockOutcome = jest.fn()
jest.mock('@/teacher/session-queries', () => ({
  useWeekSessions: () => ({
    isPending: false,
    isError: false,
    isRefetching: false,
    refetch: jest.fn(),
    data: [{ id: 's1', studentId: 'st', studentName: 'Ayşe Kaya', at: '2026-12-01T10:00:00Z', plannedAt: '2026-12-01T10:00:00Z', status: 'planlandi', durationMinutes: 60, note: null, kind: 'ders' }],
  }),
  useSessionOutcome: () => ({ mutate: mockOutcome, isPending: false }),
}))
import Calendar from '@/app/(teacher)/takvim'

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
