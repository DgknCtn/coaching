import { render, screen } from '@testing-library/react-native'

// Hata Defteri (P10b): FlashList; tarih Türkçe; çevrimdışında (sorgu diske
// yazılmaz → duraklatılır) "Yükleniyor"da takılmaz.
const mistake = (i: number, over: Record<string, unknown> = {}) => ({
  id: `m${i}`,
  status: 'review',
  subject: `Matematik ${i}`,
  topic: 'Türev',
  reason: 'bilgi_eksik',
  source: null,
  page_ref: null,
  box: 2,
  next_review_on: '2026-12-20',
  teacher_note: null,
  questionPhotoUrl: null,
  ...over,
})
let mockQ: Record<string, unknown>
jest.mock('@/student/mistake-queries', () => ({
  useMistakes: () => mockQ,
  useArchiveMistake: () => ({ mutate: jest.fn() }),
  useDeleteMistake: () => ({ mutate: jest.fn() }),
}))
jest.mock('@/student/outbox-banner', () => ({ OutboxBanner: () => null }))
jest.mock('@iz/shared/mistakes/today', () => ({ todayStats: () => ({ due: 1, reviewsToday: 0, inReview: 2, learned: 0 }) }))
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }))
import MistakeNotebook from '@/app/(student)/(student-tabs)/hata-defteri'

const base = { isPending: false, isError: false, isRefetching: false, fetchStatus: 'idle', refetch: jest.fn() }

test('kayıtlar listelenir, arşivliler gizlenir, tarih Türkçe', async () => {
  mockQ = { ...base, data: { mistakes: [mistake(1), mistake(2, { status: 'archived' })] } }
  await render(<MistakeNotebook />)
  expect(screen.getByText('Matematik 1 · Türev')).toBeTruthy()
  expect(screen.queryByText(/Matematik 2/)).toBeNull()
  expect(screen.getByText(/sonraki tekrar 20 Aralık Pazar/)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Tekrara başla (1)' })).toBeTruthy()
})

test('çevrimdışında takılmaz: bağlantı yok', async () => {
  mockQ = { ...base, isPending: true, fetchStatus: 'paused', data: undefined }
  await render(<MistakeNotebook />)
  expect(screen.getByText('Bağlantı yok')).toBeTruthy()
  expect(screen.getByText(/Hata Defterin internet gelince yüklenecek/)).toBeTruthy()
})

test('boş defter', async () => {
  mockQ = { ...base, data: { mistakes: [] } }
  await render(<MistakeNotebook />)
  expect(screen.getByText('Henüz kayıt yok')).toBeTruthy()
})
