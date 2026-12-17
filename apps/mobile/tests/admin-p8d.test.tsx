import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, renderHook, screen } from '@testing-library/react-native'

// P8d · GELİR (sipariş sonuçlandırma), PARTNERLER.
const mockRpc = jest.fn(async () => ({ data: null, error: null }))
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...(a as [])) } }))
let mockBio = true
jest.mock('@/features/biometric-lock', () => ({ confirmBiometric: jest.fn(async () => mockBio) }))
const mockToast = { success: jest.fn(), error: jest.fn() }
jest.mock('@/ui/toast', () => ({
  get toast() {
    return mockToast
  },
}))
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }))
jest.mock('@/ui/back-link', () => ({ BackLink: () => null }))
import * as queries from '@/admin/queries'
import AdminRevenue from '@/app/yonetim/gelir'
import AdminPartners from '@/app/yonetim/partnerler'

const O = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
let client: QueryClient
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { mutations: { retry: false }, queries: { retry: false, gcTime: Infinity } } })
  jest.clearAllMocks()
  mockBio = true
})
afterEach(() => {
  client.clear()
  jest.restoreAllMocks()
})
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
const q = <T,>(data: T) => ({ data, isPending: false, isError: false, isRefetching: false, fetchStatus: 'idle', refetch: jest.fn() })

describe('siparişi sonuçlandır', () => {
  async function resolve(input: { orderId: string; outcome: 'paid' | 'failed'; reason: string }) {
    const { result } = await renderHook(() => queries.useResolveOrder(), { wrapper })
    await act(async () => {
      await result.current.mutateAsync(input).catch(() => {})
    })
  }
  it('kısa gerekçe: onay ve RPC yok', async () => {
    await resolve({ orderId: O, outcome: 'paid', reason: 'kısa' })
    expect(mockRpc).not.toHaveBeenCalled()
  })
  it('onay verilmezse RPC yok', async () => {
    mockBio = false
    await resolve({ orderId: O, outcome: 'paid', reason: 'Havale ile ödendi, dekont geldi' })
    expect(mockRpc).not.toHaveBeenCalled()
  })
  it('geçerli: admin_resolve_order doğru argümanlarla', async () => {
    await resolve({ orderId: O, outcome: 'failed', reason: 'Kart reddedildi, müşteri vazgeçti' })
    expect(mockRpc).toHaveBeenCalledWith('admin_resolve_order', { p_order_id: O, p_outcome: 'failed', p_reason: 'Kart reddedildi, müşteri vazgeçti' })
  })
})

describe('gelir ve partner ekranları', () => {
  it('bekleyen ödeme ve belirteç uyarısı görünür', async () => {
    jest.spyOn(queries, 'useAdminRevenue').mockReturnValue(
      q({
        monthly: [{ month: '2026-12', kurus: 99900, orders: 1 }],
        active_licenses: 2,
        licensed_students: 30,
        expiring: [],
        failed: [],
        pending: [{ order_id: O, workspace_id: 'w', workspace_name: 'Deneme Koçluk', kurus: 49900, created_at: '2026-12-10T10:00:00Z', has_token: false }],
      }) as never
    )
    await render(<AdminRevenue />, { wrapper })
    expect(screen.getByText('Bekleyen ödemeler (1)')).toBeTruthy()
    expect(screen.getByText(/elle mutabakat gerekiyor/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Sonuçlandır' })).toBeTruthy()
  })
  it('partner oranları yüzde olarak (0,2 → %20)', async () => {
    jest.spyOn(queries, 'useAdminPartners').mockReturnValue(
      q([{ partner_id: 'p', code: 'ALI10', name: 'Ali', email: null, commission_rate: 0.2, customer_discount_rate: 0.1, status: 'active', referral_count: 3, paying_count: 1, total_kurus: 0, unpaid_kurus: 0, payable_kurus: 0 }]) as never
    )
    await render(<AdminPartners />, { wrapper })
    expect(screen.getByText(/komisyon %20 · müşteri indirimi %10/)).toBeTruthy()
  })
})
