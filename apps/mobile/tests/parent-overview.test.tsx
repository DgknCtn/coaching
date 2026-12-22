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
  teacherName: 'Deniz Öğretmen',
}
jest.mock('@/parent/queries', () => ({ useParentStudent: () => ({ data: mockData, isPending: false, isError: false, refetch: jest.fn() }) }))
jest.mock('@/parent/parent-screen', () => ({
  ParentScreen: ({ children }: { children: (child: { id: string }) => React.ReactNode }) => children({ id: 's1' }),
}))
jest.mock('@/features/first-run', () => ({ WelcomeCard: () => null }))
jest.mock('@/features/notification-prompt', () => ({ NotificationPrompt: () => null }))
import ParentOverview from '@/app/(parent)/(parent-tabs)/ozet'

beforeEach(() => {
  jest.useFakeTimers({ now: TODAY })
})
afterEach(() => {
  jest.useRealTimers()
})

test('üst bant hangi işin, ne kadarının, kaç gündür geciktiğini söyler', async () => {
  await render(<ParentOverview />)
  expect(screen.getByText('Biyoloji ödevinin 19 sayfası 4 gündür gecikiyor.')).toBeTruthy()
  expect(screen.getByText('Deniz Öğretmen ile iletişime geçebilirsiniz.')).toBeTruthy()
  expect(screen.queryByText(/ödev grubu/)).toBeNull()
})

test('Son ödevler ortak cümleyi kurar', async () => {
  await render(<ParentOverview />)
  expect(screen.getByText("24 sayfanın 5'i gönderildi, onay bekliyor. 19 sayfa gecikti.")).toBeTruthy()
})
