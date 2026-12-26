import { fireEvent, render, screen } from '@testing-library/react-native'

const mockPush = jest.fn()
jest.mock('expo-router', () => ({ router: { push: (r: unknown) => mockPush(r) } }))
let mockData: Record<string, unknown>
const mockSeen = jest.fn()
jest.mock('@/teacher/today-queries', () => ({
  useTeacherToday: () => ({ data: mockData, isPending: false, isError: false, refetch: jest.fn() }),
  useMarkNoteSeen: () => ({ mutate: mockSeen }),
}))
jest.mock('@/auth/session', () => ({ useAuth: () => ({ state: { status: 'signedIn', profile: { fullName: 'Deniz Aksoy' } } }) }))
jest.mock('@/features/inbox', () => ({ useInbox: () => ({ data: [] }), unreadCount: () => 3 }))
jest.mock('@/features/first-run', () => {
  const { Text } = jest.requireActual('react-native')
  return { SetupChecklist: () => <Text>KURULUM</Text> }
})
jest.mock('@/features/purchase/moments', () => ({ TrialEndingCard: () => null }))
jest.mock('@/features/notification-prompt', () => ({ NotificationPrompt: () => null }))
import Today from '@/app/(teacher)/(teacher-tabs)/bugun'

const row = (n: number, over: Record<string, unknown> = {}) => ({ studentId: `s${n}`, name: `Öğrenci ${n}`, status: 'yolunda', reason: 'Yolunda', percent: 40, ...over })
const base = { sessions: [], approvalCount: 0, approvals: [], roster: [row(1)], attention: [], notes: [], studentCount: 1 }
const show = (over: Record<string, unknown>) => {
  mockData = { ...base, ...over }
  return render(<Today />)
}
beforeEach(() => jest.clearAllMocks())

test('ana iş: onay bekleyenler, kimlerden geldiğiyle', async () => {
  await show({ approvalCount: 9, approvals: [1, 2, 3, 4].map(n => ({ studentId: `s${n}`, name: `Öğrenci ${n}` })) })
  expect(screen.getByLabelText('9 çalışma onayınızı bekliyor. Öğrenci 1, Öğrenci 2 ve 2 öğrenci daha')).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: 'Onayla' }))
  expect(mockPush).toHaveBeenCalledWith('/onaylar')
})

test('kim nerede: neden ve ilerleme; en çok 5 satır, hepsi öğrenci listesinde', async () => {
  await show({ approvalCount: 1, roster: [row(1, { status: 'geride', reason: '3 gündür teslim yok' }), ...[2, 3, 4, 5, 6].map(n => row(n))], studentCount: 6 })
  expect(screen.getByText('3 gündür teslim yok')).toBeTruthy()
  expect(screen.queryByText('Öğrenci 6')).toBeNull()
  await fireEvent.press(screen.getByRole('button', { name: /^Öğrenci 2\. Yolunda\. Bu hafta %40/ }))
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/ogrenci', params: { id: 's2' } })
  await fireEvent.press(screen.getByRole('button', { name: 'Bütün öğrenciler (6)' }))
  expect(mockPush).toHaveBeenLastCalledWith('/ogrenciler')
})

test('hiçbir iş yoksa: her şey yolunda', async () => {
  await show({})
  expect(screen.getByText('Bugün her şey yolunda')).toBeTruthy()
})

test('bugünün dersi öğrenciye gider; okunamadıysa söyler', async () => {
  await show({ approvalCount: 1, sessions: [{ id: 'x', at: '2020-01-01T12:00:00Z', kind: 'ders', studentId: 's1', studentName: 'Ada' }] })
  await fireEvent.press(screen.getByRole('button', { name: '15:00, Ada, Ders' }))
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/ogrenci', params: { id: 's1' } })
  mockData = { ...base, sessions: null }
  await screen.rerender(<Today />)
  expect(screen.getByText('Dersler şu an alınamadı.')).toBeTruthy()
})

test('zil okunmamışı söyler; ödev ver sabit düğme', async () => {
  await show({})
  await fireEvent.press(screen.getByRole('button', { name: 'Bildirimler, 3 yeni' }))
  expect(mockPush).toHaveBeenLastCalledWith('/bildirimler')
  await fireEvent.press(screen.getByRole('button', { name: 'Ödev ver' }))
  expect(mockPush).toHaveBeenLastCalledWith('/ogrenciler?hedef=odev')
})

test('gün notu "Gördüm" ile kalkar', async () => {
  await show({ notes: [{ id: 'n1', studentId: 's1', studentName: 'Ada', date: '2026-12-22', text: 'Yetişmedi', seen: false }] })
  await fireEvent.press(screen.getByRole('button', { name: 'Gördüm' }))
  expect(mockSeen).toHaveBeenCalledWith('n1')
})

test('öğrencisi olan öğretmende ana iş kurulum kartlarının üstünde', async () => {
  await show({ approvalCount: 1, approvals: [{ studentId: 's1', name: 'Ada' }] })
  const order = screen.getAllByText(/^(KURULUM|KARŞILAMA|Kim nerede\?|Onayla)$/).map(n => n.props.children)
  expect(order).toEqual(['Onayla', 'Kim nerede?', 'KURULUM'])
})

test('yeni öğretmende tek iş: ilk haftayı hazırlamak', async () => {
  await show({ studentCount: 0, roster: [] })
  expect(screen.getByRole('button', { name: 'İlk haftayı hazırla' })).toBeTruthy()
  expect(screen.queryByText(/KARŞILAMA|KURULUM/)).toBeNull()
})
