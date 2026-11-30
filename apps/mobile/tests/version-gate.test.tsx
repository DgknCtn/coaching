import { render, screen, waitFor } from '@testing-library/react-native'
import { Text } from 'react-native'

const mockApi = jest.fn()
jest.mock('@/lib/api', () => ({ api: (...a: unknown[]) => mockApi(...a) }))
jest.mock('expo-application', () => ({ nativeApplicationVersion: '0.1.0' }))
import { VersionGate } from '@/features/version-gate'

const cfg = (min: string, maintenance: string | null = null) => ({
  ok: true,
  data: { minVersion: { ios: min, android: min }, storeUrl: { ios: null, android: null }, maintenance },
})

test('sürüm yeterliyse uygulama açılır', async () => {
  mockApi.mockResolvedValue(cfg('0.1.0'))
  await render(<VersionGate><Text>içerik</Text></VersionGate>)
  await waitFor(() => expect(mockApi).toHaveBeenCalled())
  expect(screen.getByText('içerik')).toBeTruthy()
})

test('eski sürümde güncelleme ekranı', async () => {
  mockApi.mockResolvedValue(cfg('0.2.0'))
  await render(<VersionGate><Text>içerik</Text></VersionGate>)
  await waitFor(() => expect(screen.getByText('Güncelleme gerekli')).toBeTruthy())
  expect(screen.queryByText('içerik')).toBeNull()
})

test('sunucuya ulaşılamazsa açılır (çevrimdışı kilitlenmez)', async () => {
  mockApi.mockResolvedValue({ ok: false, error: 'x', status: 0 })
  await render(<VersionGate><Text>içerik</Text></VersionGate>)
  await waitFor(() => expect(mockApi).toHaveBeenCalled())
  expect(screen.getByText('içerik')).toBeTruthy()
})

test('bakım mesajı', async () => {
  mockApi.mockResolvedValue(cfg('0.1.0', 'Saat 03:00’e kadar bakımdayız.'))
  await render(<VersionGate><Text>içerik</Text></VersionGate>)
  await waitFor(() => expect(screen.getByText('Saat 03:00’e kadar bakımdayız.')).toBeTruthy())
})
