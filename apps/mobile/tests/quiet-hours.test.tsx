import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// Sessiz saat (197): satır yoksa 22–08; seçim kaydedilir; seçenekler sınırlı.
const mockUpsert = jest.fn(async (_row: unknown) => ({ error: null }))
let mockRow: { quiet_start: number; quiet_end: number } | null = null
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: mockRow, error: null }) }) }),
      upsert: (row: unknown) => mockUpsert(row),
    }),
  },
}))
jest.mock('@/auth/session', () => ({ useAuth: () => ({ state: { status: 'signedIn', profile: { id: 'p1' } } }) }))
import { QuietHours } from '@/features/quiet-hours'

const wrap = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <QuietHours />
    </QueryClientProvider>
  )

beforeEach(() => {
  mockRow = null
  jest.clearAllMocks()
})

test('satır yoksa varsayılan 22:00–08:00; seçim kaydedilir', async () => {
  await wrap()
  expect(await screen.findByText(/22:00 ile 08:00 arasında/, {}, { timeout: 5000 })).toBeTruthy()
  await fireEvent.press(screen.getByRole('radio', { name: '23:00' }))
  await waitFor(() => expect(mockUpsert).toHaveBeenCalledWith(expect.objectContaining({ profile_id: 'p1', quiet_start: 23, quiet_end: 8 })), { timeout: 5000 })
  expect(screen.getByText(/23:00 ile 08:00 arasında/)).toBeTruthy()
})

test('kayıtlı ayar gösterilir; gece bütünüyle açık bırakılamaz (00:00–05:00 seçeneği yok)', async () => {
  mockRow = { quiet_start: 21, quiet_end: 7 }
  await wrap()
  expect(await screen.findByText(/21:00 ile 07:00 arasında/, {}, { timeout: 5000 })).toBeTruthy()
  expect(screen.queryByRole('radio', { name: '00:00' })).toBeNull()
  expect(screen.queryByRole('radio', { name: '05:00' })).toBeNull()
})
