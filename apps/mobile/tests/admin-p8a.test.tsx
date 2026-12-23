import { render, screen, waitFor } from '@testing-library/react-native'
import { Text } from 'react-native'

// P8a · YÖNETİCİ PANELİ: yönlendirme kuralı, zorunlu biyometrik kilit,
// panel özetinin "dikkat" listesi ve sayıları.
import { adminMode, adminPanelOpen } from '@/lib/admin-mode'

describe('yönetici paneli ne zaman açık', () => {
  it('yalnız yönetici (panel yok) doğrudan panele gider', () => {
    expect(adminPanelOpen(true, null, false)).toBe(true)
  })
  it('öğretmen de olan yönetici öğretmen panelinde başlar, geçişle açılır', () => {
    expect(adminPanelOpen(true, 'teacher', false)).toBe(false)
    expect(adminPanelOpen(true, 'teacher', true)).toBe(true)
  })
  it('yönetici olmayan hesapta hiçbir durumda açılmaz', () => {
    expect(adminPanelOpen(false, null, true)).toBe(false)
    expect(adminPanelOpen(false, 'teacher', true)).toBe(false)
  })
  it('mod bellekte; çıkışla kapanır', () => {
    adminMode.enter()
    expect(adminMode.get()).toBe(true)
    adminMode.exit()
    expect(adminMode.get()).toBe(false)
  })
})

// Biyometrik kilit: tercih KAPALI olsa da yöneticide açılır.
let mockIsAdmin = true
jest.mock('@/auth/session', () => ({
  useAuth: () => ({ state: { status: 'signedIn', isAdmin: mockIsAdmin, access: { kind: 'ok', area: 'teacher' } }, signOut: jest.fn() }),
}))
jest.mock('@/lib/prefs', () => ({ prefs: { biometricLock: async () => false } }))
jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: async () => true,
  isEnrolledAsync: async () => true,
  authenticateAsync: async () => ({ success: false }),
}))
import { BiometricLock } from '@/features/biometric-lock'

describe('biyometrik kilit', () => {
  it('yöneticide tercih kapalıyken de kilitler', async () => {
    mockIsAdmin = true
    await render(
      <BiometricLock>
        <Text>içerik</Text>
      </BiometricLock>
    )
    await waitFor(() => expect(screen.getByText('İZ kilitli')).toBeTruthy())
  })
  it('yönetici olmayanda tercih kapalıysa kilitlemez', async () => {
    mockIsAdmin = false
    await render(
      <BiometricLock>
        <Text>içerik</Text>
      </BiometricLock>
    )
    await new Promise(r => setTimeout(r, 50))
    expect(screen.queryByText('İZ kilitli')).toBeNull()
  })
})

// Panel: dikkat listesi ve sayılar.
const mockPanel = {
  data: {
    overview: {
      total_workspaces: 5, trial_workspaces: 2, licensed_workspaces: 3, total_students: 28, open_tickets: 2,
      revenue_kurus: 1234500, pending_kurus: 0, expiring_trials: 0, awaiting_payment: 0, at_student_limit: 0, unmatched_orders: 0,
    },
    counts: {
      teachers: 4, students: 28, students_with_account: 10, parents: 6, active_teachers_7d: 2, active_teachers_30d: 3,
      active_students_7d: 9, active_students_30d: 12, active_parents_7d: 1, active_parents_30d: 2, new_workspaces_30d: 1,
    },
    system: {
      db_bytes: 0, tables: [], purge_overdue: 0, deletion_pending: 1, deletion_due: 0, pin_locked: 0, rate_limit_rows: 0,
      cron: [{ job: 'purge-auth-events', started_at: new Date().toISOString(), ok: true, affected: 0, error: null }],
    },
    inbox: {
      revenue: null, deletions: [], submissions: [],
      tickets: [{ ticket_id: 't1', workspace_name: 'Alan A', subject: 'Fatura sorusu', status: 'open', last_message_at: new Date(Date.now() - 3.5 * 86_400_000).toISOString() }],
    },
  },
  isPending: false, isError: false, isRefetching: false, fetchStatus: 'idle', refetch: jest.fn(),
}
jest.mock('@/admin/queries', () => ({ useAdminPanel: () => mockPanel }))
jest.mock('@/features/web-only', () => ({ openWebPanel: jest.fn() }))
import AdminPanel from '@/app/yonetim/(admin-tabs)/panel'

describe('yönetici paneli ekranı', () => {
  it('dikkat listesi ve özet sayılar', async () => {
    await render(<AdminPanel />)
    // Talep adıyla ve sayfasıyla; sayısı ayrıca yinelenmez.
    expect(screen.getByRole('link', { name: 'Acil, Fatura sorusu, Alan A · 3 gündür yanıt bekliyor' })).toBeTruthy()
    expect(screen.queryByText('2 açık destek talebi bekliyor')).toBeNull()
    expect(screen.getByText(/bir bölümü alınamadı/)).toBeTruthy()
    expect(screen.getByLabelText('Dönüşüm: %60')).toBeTruthy()
    expect(screen.getByLabelText(/Gelir \(toplam\): 12\.345\s₺/)).toBeTruthy()
    expect(screen.getByLabelText(/Öğrenci: 28, 7 günde aktif 9/)).toBeTruthy()
  })
})
