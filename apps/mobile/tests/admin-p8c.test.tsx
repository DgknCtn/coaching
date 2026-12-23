import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, renderHook, screen } from '@testing-library/react-native'

// P8c · DESTEK TALEPLERİ VE KULLANICILAR.
const mockRpc = jest.fn(async () => ({ data: null, error: null }))
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...(a as [])) } }))
jest.mock('@/features/biometric-lock', () => ({ confirmBiometric: jest.fn(async () => true) }))
const mockToast = { success: jest.fn(), error: jest.fn() }
jest.mock('@/ui/toast', () => ({
  get toast() {
    return mockToast
  },
}))
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useLocalSearchParams: () => ({}) }))
import * as queries from '@/admin/queries'
import AdminTickets from '@/app/yonetim/(admin-tabs)/talepler'
import AdminUsers from '@/app/yonetim/(admin-tabs)/kullanicilar'

const T = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
let client: QueryClient
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { mutations: { retry: false }, queries: { retry: false, gcTime: Infinity } } })
  jest.clearAllMocks()
})
afterEach(() => {
  client.clear()
  jest.restoreAllMocks()
})
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>

describe('talep işlemi', () => {
  it('yanıt reply_support_ticket ile gider; boş yanıt gitmez', async () => {
    const { result } = await renderHook(() => queries.useAdminTicketOp(T), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({ kind: 'reply', body: '   ' }).catch(() => {})
    })
    expect(mockRpc).not.toHaveBeenCalled()
    await act(async () => {
      await result.current.mutateAsync({ kind: 'reply', body: ' Merhaba, düzelttik. ' })
    })
    expect(mockRpc).toHaveBeenCalledWith('reply_support_ticket', { p_ticket_id: T, p_body: 'Merhaba, düzelttik.' })
  })
  it('kapatma close_support_ticket ile gider', async () => {
    const { result } = await renderHook(() => queries.useAdminTicketOp(T), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({ kind: 'close' })
    })
    expect(mockRpc).toHaveBeenCalledWith('close_support_ticket', { p_ticket_id: T })
    expect(mockToast.success).toHaveBeenCalledWith('Talep kapatıldı.')
  })
})

const q = <T,>(data: T) => ({ data, isPending: false, isError: false, isRefetching: false, fetchStatus: 'idle', refetch: jest.fn() })
const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()

describe('talepler ekranı', () => {
  it('sırası bizde olan önde ve işaretli; yanıtlanan ayrı durur, gecikmiş sayılmaz', async () => {
    jest.spyOn(queries, 'useAdminTickets').mockReturnValue(
      q({
        rows: [
          { ticket_id: '1', workspace_name: 'A', opened_by: 'Ayşe', subject: 'Eski kapalı', category: 'genel', status: 'closed', priority: 'normal', message_count: 3, last_message_at: ago(10), created_at: ago(12) },
          { ticket_id: '2', workspace_name: 'B', opened_by: 'Burak', subject: 'PIN çalışmıyor', category: 'genel', status: 'open', priority: 'normal', message_count: 1, last_message_at: ago(3), created_at: ago(3) },
          { ticket_id: '3', workspace_name: 'C', opened_by: 'Burak', subject: 'Yanıtladığımız', category: 'genel', status: 'answered', priority: 'normal', message_count: 1, last_message_at: ago(9), created_at: ago(9) },
        ],
        metrics: { tickets: 2, answered: 1, median_first_reply_hours: 5, by_category: {} },
      }) as never
    )
    await render(<AdminTickets />, { wrapper })
    expect(screen.getByText('Yanıt bekleyen (1)')).toBeTruthy()
    expect(screen.getByText('Yanıtlanan (1)')).toBeTruthy()
    expect(screen.queryByText(/9 gündür/)).toBeNull()
    expect(screen.getByText(/3 gündür yanıtsız/)).toBeTruthy()
    expect(screen.getByText('Kapananlar')).toBeTruthy()
  })
})

describe('kullanıcılar ekranı', () => {
  it('rol, yönetici ve son giriş görünür', async () => {
    jest.spyOn(queries, 'useAdminUsers').mockReturnValue(
      q([{ profile_id: 'p1', full_name: 'Doğukan', email: 'd@ornek.com', roles: ['owner', 'teacher'], owned_workspaces: 1, is_platform_admin: true, is_partner: false, created_at: ago(100), last_sign_in_at: null }]) as never
    )
    await render(<AdminUsers />, { wrapper })
    expect(screen.getByLabelText('Doğukan, Yönetici, Sahip, Öğretmen')).toBeTruthy()
    expect(screen.getByText(/son giriş yok/)).toBeTruthy()
  })
})
