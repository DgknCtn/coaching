import { fireEvent, render, screen } from '@testing-library/react-native'

let mockData: Record<string, unknown> = {}
const mockNotice = jest.fn()
jest.mock('@/parent/parent-screen', () => ({
  ParentScreen: ({ children }: { children: (c: { id: string }) => unknown }) => children({ id: 's1' }),
}))
jest.mock('@/parent/queries', () => ({
  currentMonthLabel: () => 'Aralık 2026',
  useLinkedStudents: () => ({ data: [{ id: 's1' }] }),
  useParentStudent: () => ({ isPending: false, data: mockData }),
  usePaymentNotice: () => ({ mutate: mockNotice, isPending: false }),
}))
import ParentPayments from '@/app/(parent)/(parent-tabs)/odemeler'

const base = {
  monthCounts: { planned: 4, done: 2 },
  sessions: { ok: true, data: [{ id: 'x', planned_at: '2026-12-02T10:00:00Z', actual_at: null, current_planned_at: null, status: 'yapildi', service_id: 'sv', duration_minutes: 60 }] },
  serviceLabelByServiceId: { sv: 'Online Özel ders' },
  hasOpenNotice: false,
  paymentState: 'pending',
}

// Gerçek ders ücretinin takibi; satış dili yok, ödeme uygulamadan yapılmaz.
const SALES = /satın|fiyat|₺|abonelik|yükselt|kart bilgisi/i

test('bekleyen ödemede "Ödeme yaptım" bildirim gönderir', async () => {
  mockData = base
  await render(<ParentPayments />)
  expect(screen.getByText('2 / 4 hizmet yapıldı.')).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: 'Ödeme yaptım' }))
  await fireEvent.press(screen.getByRole('button', { name: 'Bildirimi gönder' }))
  expect(mockNotice).toHaveBeenCalledWith({ studentId: 's1', note: '' }, expect.anything())
  expect(JSON.stringify(screen.toJSON())).not.toMatch(SALES)
})

test('açık bildirim varsa düğme yok, bekleme mesajı var', async () => {
  mockData = { ...base, hasOpenNotice: true }
  await render(<ParentPayments />)
  expect(screen.queryByRole('button', { name: 'Ödeme yaptım' })).toBeNull()
  expect(screen.getByText('Ödeme bildiriminiz öğretmene iletildi, onay bekleniyor.')).toBeTruthy()
})

test('ödendiyse düğme yok', async () => {
  mockData = { ...base, paymentState: 'paid' }
  await render(<ParentPayments />)
  expect(screen.getByText('Ödendi')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Ödeme yaptım' })).toBeNull()
})

test('bölüm sorgusu düşerse "alınamadı"', async () => {
  mockData = { ...base, sessions: { ok: false, error: 'x' } }
  await render(<ParentPayments />)
  expect(screen.getByText('Bu bölüm şu an alınamadı. Aşağı çekerek yenileyin.')).toBeTruthy()
})
