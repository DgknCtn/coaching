import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import * as Notifications from 'expo-notifications'

const mockUpsert = jest.fn(async () => ({ error: null }))
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: jest.fn(),
    from: () => ({
      select: () => ({ eq: async () => ({ data: [{ event: 'support_reply', enabled: false }], error: null }) }),
      upsert: mockUpsert,
    }),
  },
}))
jest.mock('@/auth/session', () => ({
  useAuth: () => ({ state: { status: 'signedIn', profile: { id: 'p1' }, access: { kind: 'ok', area: 'teacher' } } }),
}))
jest.mock('expo-router', () => ({ router: { canGoBack: () => false } }))
jest.mock('@/features/inbox', () => ({ InboxSection: () => null }))
jest.mock('@/features/quiet-hours', () => ({ QuietHours: () => null }))
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { NotificationsScreen } from '@/features/notifications-screen'

function wrap() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <NotificationsScreen />
    </QueryClientProvider>
  )
}

// §6.5: sistem istemi yalnız "Bildirimleri aç" ile; olay başına tercih.
test('öğretmen olayları, kapalı tercih ve izin istemi', async () => {
  await wrap()
  expect(screen.getAllByText('Öğrenci ödev teslim ettiğinde').length).toBeGreaterThan(0)
  expect(screen.queryByText('Yeni ödev geldiğinde')).toBeNull()
  await waitFor(() => expect(screen.getByLabelText('Destek talebinize yanıt geldiğinde').props.value).toBe(false))
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled()
  await fireEvent.press(await screen.findByRole('button', { name: 'Bildirimleri aç' }))
  expect(Notifications.requestPermissionsAsync).toHaveBeenCalled()
  await fireEvent(screen.getByLabelText('Öğrenci ödev teslim ettiğinde'), 'valueChange', false)
  await waitFor(() => expect(mockUpsert).toHaveBeenCalledWith(expect.objectContaining({ profile_id: 'p1', event: 'homework_submitted', enabled: false })))
})
