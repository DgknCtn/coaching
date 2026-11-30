import { fireEvent, render, screen } from '@testing-library/react-native'

let mockRole = 'owner'
let mockPending: unknown = null
const mockRequest = jest.fn()
const mockCancel = jest.fn()
jest.mock('@/teacher/use-teacher', () => ({ useTeacher: () => ({ workspaceId: 'ws', profileId: 'p', role: mockRole, fullName: 'Ali' }) }))
jest.mock('@/teacher/settings-queries', () => ({
  svc: {},
  supabase: {},
  useSettings: () => ({ data: { workspaceName: 'Ali Koçluk', pendingDeletion: mockPending } }),
  useSettingsOp: (run: { name?: string }) => ({ mutate: (v: unknown) => (String(run).includes('cancelDeletion') ? mockCancel(v) : mockRequest(v)), isPending: false }),
}))
jest.mock('expo-router', () => ({ router: { canGoBack: () => false, back: jest.fn() } }))
import AccountData from '@/app/(teacher)/hesap-veri'

beforeEach(() => {
  jest.clearAllMocks()
  mockRole = 'owner'
  mockPending = null
})

// Uygulama içi hesap silme (Apple 5.1.1(v)): ad yazılmadan talep açılmaz.
test('çalışma alanı adı yazılınca talep açılır', async () => {
  await render(<AccountData />)
  const btn = screen.getByRole('button', { name: 'Silme talebi oluştur' })
  expect(btn.props.accessibilityState.disabled).toBe(true)
  await fireEvent.changeText(screen.getByLabelText('Onaylamak için çalışma alanının adını yazın'), 'Ali Koçluk')
  await fireEvent.press(screen.getByRole('button', { name: 'Silme talebi oluştur' }))
  expect(mockRequest).toHaveBeenCalledWith('')
})

test('sahip olmayan öğretmen talep açamaz', async () => {
  mockRole = 'teacher'
  await render(<AccountData />)
  expect(screen.queryByRole('button', { name: 'Silme talebi oluştur' })).toBeNull()
  expect(screen.getByText('Çalışma alanının silinmesini yalnız sahibi talep edebilir.')).toBeTruthy()
})

test('açık talep iptal edilebilir', async () => {
  mockPending = { id: 'r1', execute_after: '2026-12-31', requested_by_name: null }
  await render(<AccountData />)
  await fireEvent.press(screen.getByRole('button', { name: 'Talebi iptal et' }))
  expect(mockCancel).toHaveBeenCalledWith('r1')
})
