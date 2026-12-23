import { act, fireEvent, render, screen } from '@testing-library/react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'

const mockRecord = jest.fn()
let mockStudent = 'stu-1'
jest.mock('@/student/focus-queries', () => ({
  useRecordFocus: () => ({ mutate: mockRecord, isPending: false }),
  useDeleteFocus: () => ({ mutate: jest.fn(), isPending: false }),
  useFocusReport: () => ({ data: { available: true, minutes: 0, sessions: 0, activeDays: 0, days: [], works: [], recent: [] } }),
}))
jest.mock('@/student/use-student', () => ({ useStudent: () => ({ data: { studentId: mockStudent, workspaceId: 'w' } }) }))
jest.mock('expo-crypto', () => ({ randomUUID: () => 'yeni-kimlik' }))
import { FocusRunning, FocusStart } from '@/student/focus'
import { resetFocusForTests } from '@/student/focus-store'

const T0 = Date.parse('2026-12-23T10:00:00Z')
const at = (minutes: number) => jest.spyOn(Date, 'now').mockReturnValue(T0 + minutes * 60_000)
const work = { title: 'TYT Matematik', detail: 'Test 1-4' }
const Both = () => (
  <>
    <FocusRunning />
    <FocusStart work={work} />
  </>
)
const settle = () => act(async () => {})

beforeEach(async () => {
  jest.clearAllMocks()
  mockStudent = 'stu-1'
  resetFocusForTests()
  await AsyncStorage.clear()
  at(0)
})
afterEach(() => jest.restoreAllMocks())

test('başlat, durdur: işin adı ve dakikasıyla kaydedilir', async () => {
  await render(<Both />)
  await settle()
  await fireEvent.press(screen.getByRole('button', { name: 'Süre tut' }))
  expect(screen.getByText('Test 1-4')).toBeTruthy()
  at(35)
  await fireEvent.press(screen.getByRole('button', { name: 'Durdur ve kaydet' }))
  expect(mockRecord.mock.calls[0][0]).toMatchObject({ id: 'yeni-kimlik', minutes: 35, work, startedAt: '2026-12-23T10:00:00.000Z' })
})

test('uygulama kapanıp açılınca süre sürer; başka öğrenci görmez', async () => {
  await AsyncStorage.setItem('focus.running.v1:stu-1', JSON.stringify({ id: 'a', startedAt: T0 - 10 * 60_000, work }))
  const view = await render(<FocusRunning />)
  await settle()
  expect(screen.getByText('10:00')).toBeTruthy()
  await view.unmount()
  mockStudent = 'stu-2'
  await render(<FocusRunning />)
  await settle()
  expect(screen.queryByText('TYT Matematik')).toBeNull()
})

test('iki saati geçen sayaç süreyi sorar, 3 saat yazmaz', async () => {
  await AsyncStorage.setItem('focus.running.v1:stu-1', JSON.stringify({ id: 'a', startedAt: T0 - 300 * 60_000, work }))
  await render(<FocusRunning />)
  await settle()
  await fireEvent.press(screen.getByRole('button', { name: 'Durdur ve kaydet' }))
  expect(mockRecord).not.toHaveBeenCalled()
  await fireEvent.changeText(screen.getByLabelText('Gerçekte kaç dakika çalıştın?'), '50')
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }))
  expect(mockRecord.mock.calls[0][0]).toMatchObject({ minutes: 50 })
})

test('kayıt gitmezse dakika durur ve aynı dakika yeniden gönderilir', async () => {
  mockRecord.mockImplementationOnce((_v, o) => o.onError(new Error('Bağlantı yok')))
  await render(<Both />)
  await settle()
  await fireEvent.press(screen.getByRole('button', { name: 'Süre tut' }))
  at(20)
  await fireEvent.press(screen.getByRole('button', { name: 'Durdur ve kaydet' }))
  expect(screen.getByText('Henüz kaydedilmedi')).toBeTruthy()
  at(90)
  await fireEvent.press(screen.getByRole('button', { name: 'Tekrar dene' }))
  expect(mockRecord.mock.calls[1][0]).toMatchObject({ id: 'yeni-kimlik', minutes: 20 })
})
