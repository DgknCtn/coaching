import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'

const mockRpc = jest.fn(async () => ({ error: null }))
let mockPending: unknown = null
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...a: unknown[]) => mockRpc(...(a as [])),
    from: () => {
      const q = { select: () => q, eq: () => q, in: () => q, maybeSingle: async () => ({ data: mockPending, error: null }) }
      return q
    },
  },
}))
let mockArea = 'student'
jest.mock('@/auth/session', () => ({
  useAuth: () => ({ state: { status: 'signedIn', profile: { id: 'p1' }, access: { kind: 'ok', area: mockArea, workspaceId: 'ws', roles: [mockArea] } } }),
}))
jest.mock('expo-router', () => ({ router: { canGoBack: () => false } }))
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { DeleteAccountScreen } from '@/features/delete-account-screen'

const wrap = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <DeleteAccountScreen />
    </QueryClientProvider>
  )

beforeEach(() => {
  mockRpc.mockClear()
  mockPending = null
})

// Apple 5.1.1(v): öğrenci/veli uygulama içinden silme başlatır; onay
// yazılmadan talep açılmaz.
test('öğrenci: SİL yazınca talep açılır', async () => {
  mockArea = 'student'
  await wrap()
  expect(screen.getByText(/Öğrenci kaydın ve ona bağlı bütün verin silinir/)).toBeTruthy()
  const btn = await screen.findByRole('button', { name: 'Silme talebi oluştur' })
  expect(btn.props.accessibilityState.disabled).toBe(true)
  await fireEvent.changeText(screen.getByLabelText('Onaylamak için SİL yazın'), 'sil')
  await fireEvent.press(screen.getByRole('button', { name: 'Silme talebi oluştur' }))
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('request_own_account_deletion', { p_workspace_id: 'ws', p_reason: null }))
})

test('veli: öğrencinin verisinin silinmediği söylenir; açık talep iptal edilir', async () => {
  mockArea = 'parent'
  mockPending = { id: 'r1', execute_after: '2026-12-30' }
  await wrap()
  expect(screen.getByText(/öğrenci kaydı ve verisi silinmez/)).toBeTruthy()
  await fireEvent.press(await screen.findByRole('button', { name: 'Talebi iptal et' }))
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('cancel_own_account_deletion', { p_request_id: 'r1' }))
})
