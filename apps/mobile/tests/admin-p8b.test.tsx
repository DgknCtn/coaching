import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native'

// P8b · ÇALIŞMA ALANI İŞLEMLERİ: ortak şema → biyometrik onay → RPC.
const mockRpc = jest.fn(async () => ({ data: null, error: null }))
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...(a as [])) } }))
let mockBio = true
const mockConfirm = jest.fn(async () => mockBio)
jest.mock('@/features/biometric-lock', () => ({ confirmBiometric: (...a: unknown[]) => mockConfirm(...(a as [])) }))
const mockToast = { success: jest.fn(), error: jest.fn() }
jest.mock('@/ui/toast', () => ({
  get toast() {
    return mockToast
  },
}))
import { useWorkspaceOp } from '@/admin/queries'

const WS = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
let client: QueryClient
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { mutations: { retry: false }, queries: { retry: false, gcTime: Infinity } } })
  jest.clearAllMocks()
  mockBio = true
})
afterEach(() => client.clear())
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>

async function run(op: Parameters<ReturnType<typeof useWorkspaceOp>['mutate']>[0]) {
  const { result } = await renderHook(() => useWorkspaceOp(), { wrapper })
  await act(async () => {
    await result.current.mutateAsync(op).catch(() => {})
  })
}

describe('çalışma alanı işlemi', () => {
  it('kısa gerekçe: ne biyometrik onay ne RPC', async () => {
    await run({ kind: 'extendTrial', workspaceId: WS, days: '7', reason: 'kısa' })
    expect(mockConfirm).not.toHaveBeenCalled()
    expect(mockRpc).not.toHaveBeenCalled()
    expect(mockToast.error).toHaveBeenCalledWith('Gerekçe en az 10 karakter olmalı.')
  })
  it('sınır dışı değer reddedilir (deneme en çok 30 gün)', async () => {
    await run({ kind: 'extendTrial', workspaceId: WS, days: '45', reason: 'Müşteri talebi üzerine uzatma' })
    expect(mockRpc).not.toHaveBeenCalled()
    expect(mockToast.error).toHaveBeenCalledWith('En fazla 30 gün.')
  })
  it('biyometrik onay verilmezse RPC çağrılmaz', async () => {
    mockBio = false
    await run({ kind: 'setStatus', workspaceId: WS, status: 'suspended', reason: 'Ödeme sorunu nedeniyle askı' })
    expect(mockConfirm).toHaveBeenCalled()
    expect(mockRpc).not.toHaveBeenCalled()
  })
  it('geçerli girdi: onaydan sonra doğru RPC ve argümanlar', async () => {
    await run({ kind: 'grantLicense', workspaceId: WS, studentCount: '20', months: '3', reason: 'Pilot kurum için ücretsiz lisans' })
    expect(mockRpc).toHaveBeenCalledWith('admin_grant_license', {
      p_workspace_id: WS,
      p_student_count: 20,
      p_months: 3,
      p_reason: 'Pilot kurum için ücretsiz lisans',
    })
    expect(mockToast.success).toHaveBeenCalledWith('Lisans verildi.')
  })
})

// Ekran: işlemler alanın durumuna göre; askıya alma ad onayı ister.
const mockDetail = {
  data: {
    detail: {
      workspace: { id: WS, name: 'Deneme Koçluk', type: 'individual', status: 'active', plan: 'trial', created_at: '2026-11-01T00:00:00Z', trial_ends_at: '2026-12-20T00:00:00Z', student_limit: 10, active_students: 4, last_activity_at: null },
      owner: { name: 'Burak', email: 'burak@test.com' },
      license: null,
      partner: null,
      totals: { paid_kurus: 0, pending_kurus: 0, open_tickets: 1 },
      orders: [],
    },
    activity: null,
    actions: [],
  },
  isPending: false, isError: false, isRefetching: false, fetchStatus: 'idle', refetch: jest.fn(),
}
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({ id: WS }), router: { back: jest.fn(), push: jest.fn() } }))
jest.mock('@/ui/back-link', () => ({ BackLink: () => null }))
import AdminWorkspace from '@/app/yonetim/calisma-alani'
import * as queries from '@/admin/queries'

describe('çalışma alanı ekranı', () => {
  beforeEach(() => {
    jest.spyOn(queries, 'useAdminWorkspace').mockReturnValue(mockDetail as never)
  })
  it('denemedeki alanda "Denemeyi uzat" var; askıya alma ad yazılmadan basılamaz', async () => {
    await render(<AdminWorkspace />, { wrapper })
    expect(screen.getByRole('button', { name: 'Denemeyi uzat' })).toBeTruthy()
    await fireEvent.press(screen.getAllByRole('button', { name: 'Askıya al' })[0])
    const submit = screen.getAllByRole('button', { name: 'Askıya al' }).at(-1)!
    expect(submit.props.accessibilityState?.disabled).toBe(true)
    await fireEvent.changeText(screen.getByLabelText('Onay için alan adını yazın: Deneme Koçluk'), 'Deneme Koçluk')
    expect(screen.getAllByRole('button', { name: 'Askıya al' }).at(-1)!.props.accessibilityState?.disabled).toBe(false)
  })
})
