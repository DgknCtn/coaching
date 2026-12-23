import { render, screen } from '@testing-library/react-native'

import { parentBatchSummary } from '@iz/shared/parent-status'

// VELİ ÖZETİ üç rolün ortak cümlesini kurar (web-ux-plan §2.0, V1, V2):
// gönderilen 5 sayfa "hiçbir şey yapılmamış" gibi görünmez.
const TODAY = new Date('2026-12-23T09:00:00+03:00')
const books = { title: 'Biyoloji', tracking_mode: 'page' }
const items = [
  ...Array.from({ length: 5 }, () => ({ status: 'pending_approval', rejected_at: null, books })),
  ...Array.from({ length: 19 }, () => ({ status: 'pending', rejected_at: null, books })),
]
const batch = { id: 'b1', title: '3. Ödev Planı', due_date: '2026-12-19', homework_items: items }
const mockData = {
  batchSummary: parentBatchSummary([batch], TODAY),
  bookProgress: { ok: true, data: [{}] },
  weekly: { ok: true, data: null },
  batches: { ok: true, data: [batch] },
  notebook: null,
}
const mockWeek = {
  total: 12, done: 9, soFar: 9, lastSoFar: 6, today: '2026-12-23', nextSessionAt: '2026-12-25T14:00:00Z',
  trail: [{ date: '2026-12-22', total: 1, done: 1 }, { date: '2026-12-23', total: 1, done: 0 }],
  weeks: [2, 4, 6, 8, 10, 9].map((delivered, i) => ({ startsOn: `2026-11-${16 + i}`, delivered })),
}
let mockNotes: { data?: unknown[]; isError: boolean }
let mockTeacher: { name: string; whatsapp: string | null } | null
let mockSeen: boolean | null
jest.mock('@/parent/queries', () => ({
  useParentStudent: () => ({ data: mockData, isPending: false, isError: false, refetch: jest.fn() }),
  useParentWeek: () => ({ data: mockWeek, isPending: false, isError: false }),
  useParentNotes: () => mockNotes,
  useTeacherContact: () => ({ data: mockTeacher }),
}))
jest.mock('@/parent/week-card', () => ({ WeekCardSheet: () => null }))
jest.mock('@/parent/parent-screen', () => ({
  ParentScreen: ({ children }: { children: (child: { id: string; full_name: string }) => React.ReactNode }) => children({ id: 's1', full_name: 'Elif Kaplan' }),
}))
jest.mock('@/features/first-run', () => ({ WelcomeCard: () => null, usePref: () => [mockSeen, jest.fn()] }))
jest.mock('@/features/notification-prompt', () => {
  const { Text } = jest.requireActual('react-native')
  return { NotificationPrompt: () => <Text>BİLDİRİM</Text> }
})
import ParentOverview from '@/app/(parent)/(parent-tabs)/ozet'

beforeEach(() => {
  mockNotes = { data: [{ id: 'n1', note_text: 'Bu hafta çok düzenliydi.', created_at: '2026-12-22T09:00:00Z' }], isError: false }
  mockSeen = true
  mockTeacher = { name: 'Deniz Öğretmen', whatsapp: 'https://wa.me/905320000000' }
  jest.useFakeTimers({ now: TODAY })
})
afterEach(() => {
  jest.useRealTimers()
})

test('üst bant hangi işin, ne kadarının, kaç gündür geciktiğini söyler', async () => {
  await render(<ParentOverview />)
  expect(screen.getByText('Biyoloji ödevinin 19 sayfası 4 gündür gecikiyor.')).toBeTruthy()
  expect(screen.queryByText(/ödev grubu/)).toBeNull()
})

test('Son ödevler ortak cümleyi kurar', async () => {
  await render(<ParentOverview />)
  expect(screen.getByText("24 sayfanın 5'i gönderildi, onay bekliyor. 19 sayfa gecikti.")).toBeTruthy()
})

test('tek cümle, kıyas, 6 haftalık grafik ve sıradaki ders', async () => {
  await render(<ParentOverview />)
  expect(screen.getByText("Elif bu hafta 12 çalışmanın 9'unu bitirdi.")).toBeTruthy()
  expect(screen.getByText('Geçen haftanın aynı gününden 3 çalışma fazla.')).toBeTruthy()
  expect(screen.getByLabelText('Son 6 haftada biten çalışma: 2, 4, 6, 8, 10, 9')).toBeTruthy()
  expect(screen.getByText(/25 Aralık Cuma.*17:00/)).toBeTruthy()
})

test('öğretmenin veliye notu; okunamıyorsa bölüm çizilmez', async () => {
  const view = await render(<ParentOverview />)
  expect(screen.getByText('Bu hafta çok düzenliydi.')).toBeTruthy()
  mockNotes = { data: undefined, isError: true }
  await view.rerender(<ParentOverview />)
  expect(screen.queryByText(/ÖĞRETMENİNDEN|Öğretmeninden/)).toBeNull()
})

test('karşılama görünen oturumda bildirim kartı çıkmaz', async () => {
  mockSeen = false
  const view = await render(<ParentOverview />)
  expect(screen.queryByText('BİLDİRİM')).toBeNull()
  mockSeen = true
  await view.rerender(<ParentOverview />)
  expect(screen.getByText('BİLDİRİM')).toBeTruthy()
})

test('öğretmene yazma düğmesi yalnız numara açıldıysa', async () => {
  const view = await render(<ParentOverview />)
  expect(screen.getByText('Deniz Öğretmen')).toBeTruthy()
  expect(screen.getByRole('button', { name: "WhatsApp'tan yaz" })).toBeTruthy()
  mockTeacher = { name: 'Deniz Öğretmen', whatsapp: null }
  await view.rerender(<ParentOverview />)
  expect(screen.queryByRole('button', { name: "WhatsApp'tan yaz" })).toBeNull()
})
