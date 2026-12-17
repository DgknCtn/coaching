import { render, screen } from '@testing-library/react-native'

// P10c: Finans ve Kitaplık sanal liste; çevrimdışında takılmaz.
let mockFinance: Record<string, unknown>
let mockBooks: Record<string, unknown>
const base = { isPending: false, isError: false, isRefetching: false, fetchStatus: 'idle', refetch: jest.fn() }
jest.mock('@/teacher/use-teacher', () => ({ useTeacher: () => ({ role: 'owner', workspaceId: 'w', profileId: 'p' }) }))
jest.mock('@/teacher/finance-queries', () => ({ ...jest.requireActual('@/teacher/finance-queries'), useFinanceOverview: () => mockFinance }))
jest.mock('@/teacher/plan-queries', () => ({ useWorkspaceBooks: () => mockBooks, useExportBooks: () => ({ mutate: jest.fn(), isPending: false }) }))
jest.mock('@/teacher/book-list', () => {
  const { Text } = jest.requireActual('react-native')
  return { BookLine: ({ b }: { b: { title: string } }) => <Text>{b.title}</Text> }
})
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }))
import Finance from '@/app/(teacher)/finans'
import Books from '@/app/(teacher)/kitaplar'

test('finans: öğrenciler listelenir, toplam açık gösterilir', async () => {
  mockFinance = {
    ...base,
    data: [
      { id: 's1', fullName: 'Ayşe Kaya', summary: { currentBalanceKurus: 150000, state: 'bekliyor' } },
      { id: 's2', fullName: 'Can Demir', summary: { currentBalanceKurus: 0, state: 'odendi' } },
    ],
  }
  await render(<Finance />)
  expect(screen.getByText('Ayşe Kaya')).toBeTruthy()
  expect(screen.getByText('Bugünkü toplam açık')).toBeTruthy()
})

test('finans: çevrimdışında bağlantı yok (eskiden Yükleniyor’da takılıyordu)', async () => {
  mockFinance = { ...base, isPending: true, fetchStatus: 'paused', data: undefined }
  await render(<Finance />)
  expect(screen.getByText('Bağlantı yok')).toBeTruthy()
})

test('kitaplık: 300 kitapta hepsi birden çizilmez', async () => {
  mockBooks = { ...base, data: Array.from({ length: 300 }, (_, i) => ({ id: `b${i}`, title: `Kitap ${i}` })) }
  await render(<Books />)
  const drawn = screen.queryAllByText(/^Kitap \d+$/).length
  expect(drawn).toBeGreaterThan(0)
  expect(drawn).toBeLessThan(300)
})
