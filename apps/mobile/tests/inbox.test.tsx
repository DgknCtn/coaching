import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import * as Notifications from 'expo-notifications'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// Bildirim merkezi (194): kendi satırları, okunmamış vurgusu, dokununca
// okundu + ilgili ekran, "Tümünü okundu yap", rozet = okunmamış sayısı.
const mockRows = [
  { id: 2, event: 'session_reminder', title: 'Dersin yaklaşıyor', body: "Saat 18:00'da başlıyor.", route: '/haftam', created_at: '2026-12-16T14:00:00Z', read_at: null },
  { id: 1, event: 'homework_reviewed', title: 'Ödevin onaylandı', body: 'Tebrikler.', route: '/odevler', created_at: '2026-12-15T10:00:00Z', read_at: '2026-12-15T11:00:00Z' },
]
const mockUpdates: { ids?: number[] }[] = []
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({ order: () => ({ limit: async () => ({ data: mockRows, error: null }) }) }),
      update: () => {
        const entry: { ids?: number[] } = {}
        mockUpdates.push(entry)
        const chain = {
          is: () => chain,
          in: (_c: string, ids: number[]) => ((entry.ids = ids), chain),
          then: (r: (v: unknown) => void) => r({ error: null }),
        }
        return chain
      },
    }),
  },
}))
jest.mock('@/auth/session', () => ({ useAuth: () => ({ state: { status: 'signedIn', profile: { id: 'p1' }, access: { kind: 'ok', area: 'student' } } }) }))
const mockOpen = jest.fn()
jest.mock('@/lib/open-route', () => ({ openRoute: (r: string, panel: string) => mockOpen(r, panel) }))
import { InboxSection, useBadgeSync } from '@/features/inbox'

function Badge() {
  useBadgeSync()
  return null
}
const wrap = (el: React.ReactElement) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{el}</QueryClientProvider>)

beforeEach(() => {
  mockUpdates.length = 0
  jest.clearAllMocks()
})

test('okunmamış sayısı, dokununca okundu + ekran, tümünü okundu yap', async () => {
  await wrap(<InboxSection />)
  expect(await screen.findByText('Gelen bildirimler (1)', {}, { timeout: 5000 })).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: /^Okunmadı\. Dersin yaklaşıyor/ }))
  await waitFor(() => expect(mockUpdates[0]).toEqual({ ids: [2] }), { timeout: 5000 })
  expect(mockOpen).toHaveBeenCalledWith('/haftam', 'student')
  await fireEvent.press(screen.getByRole('button', { name: 'Tümünü okundu yap' }))
  await waitFor(() => expect(mockUpdates[1]).toEqual({}), { timeout: 5000 })
})

test('okunmuş bildirime dokunmak yeniden işaretlemez', async () => {
  await wrap(<InboxSection />)
  await fireEvent.press(await screen.findByRole('button', { name: /^Ödevin onaylandı/ }))
  expect(mockUpdates).toHaveLength(0)
  expect(mockOpen).toHaveBeenCalledWith('/odevler', 'student')
})

test('simge rozeti okunmamış sayısı', async () => {
  await wrap(<Badge />)
  await waitFor(() => expect(Notifications.setBadgeCountAsync).toHaveBeenCalledWith(1), { timeout: 5000 })
})
