import { act, render, screen } from '@testing-library/react-native'
import NetInfo from '@react-native-community/netinfo'

// Çevrimdışı bandı: bağlantı yokken ve kuyrukta işlem varken görünür.
let mockPending: unknown[] = []
jest.mock('@/student/outbox-sync', () => ({ useOutboxPending: () => mockPending }))
jest.mock('@/student/use-student', () => ({ useStudent: () => ({ data: { studentId: 's1' } }) }))
import { OutboxBanner } from '@/student/outbox-banner'

function netState(isConnected: boolean) {
  ;(NetInfo.addEventListener as jest.Mock).mockImplementation((fn: (s: unknown) => void) => {
    fn({ isConnected, isInternetReachable: isConnected })
    return () => {}
  })
}

test('çevrimdışı ve bekleyen işlem varken sayıyla uyarır', async () => {
  netState(false)
  mockPending = [{ kind: 'submitItem' }]
  await render(<OutboxBanner />)
  expect(screen.getByText('Çevrimdışısın')).toBeTruthy()
  expect(screen.getByText(/1 işlem cihazında bekliyor/)).toBeTruthy()
})

test('çevrimiçi ve kuyruk boşken hiçbir şey göstermez', async () => {
  netState(true)
  mockPending = []
  await render(<OutboxBanner />)
  expect(screen.queryByText('Çevrimdışısın')).toBeNull()
})

// "Bitti" çoğu zaman yarım saniyede gider: her dokunuşta bant açılıp ekranı
// aşağı itmesin.
describe('gönderim sürerken', () => {
  beforeAll(() => jest.useFakeTimers())
  afterAll(() => jest.useRealTimers())

  test('bant ancak iş iki saniyedir bekliyorsa çıkar', async () => {
    netState(true)
    mockPending = [{}]
    await render(<OutboxBanner />)
    expect(screen.queryByText(/bekleyen işlem gönderiliyor/)).toBeNull()
    await act(async () => jest.advanceTimersByTime(2100))
    expect(screen.getByText('1 bekleyen işlem gönderiliyor…')).toBeTruthy()
  })
})
