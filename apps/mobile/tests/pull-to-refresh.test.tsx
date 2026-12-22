import { act, render } from '@testing-library/react-native'
import { NavigationContext } from 'expo-router/react-navigation'

import { PullToRefresh } from '@/ui/pull-to-refresh'

// Yenileme simgesi yalnız kullanıcı çekince döner; iş bitince ya da sekmeden
// çıkılınca durur. Ekranda olmayan sekmede açılıp kapanan simge iOS'ta asılı
// kalıyordu (simülatörde görüldü).
type Seen = { refreshing: boolean; onRefresh: () => void }
let mockSeen: Seen
jest.mock('react-native', () => {
  const rn = jest.requireActual('react-native')
  return Object.defineProperty(Object.create(rn), 'RefreshControl', {
    value: (p: Seen) => {
      mockSeen = p
      return null
    },
  })
})

async function setup(onRefresh: () => Promise<unknown>) {
  let blur = () => {}
  const navigation = {
    addListener: (e: string, fn: () => void) => {
      if (e === 'blur') blur = fn
      return () => {}
    },
  }
  await render(
    <NavigationContext value={navigation as never}>
      <PullToRefresh onRefresh={onRefresh} />
    </NavigationContext>
  )
  return { blur: () => blur() }
}

test('çekince döner, iş bitince durur', async () => {
  let finish = () => {}
  await setup(() => new Promise<void>(r => (finish = r)))
  expect(mockSeen.refreshing).toBe(false)
  await act(async () => mockSeen.onRefresh())
  expect(mockSeen.refreshing).toBe(true)
  await act(async () => finish())
  expect(mockSeen.refreshing).toBe(false)
})

test('iş sürerken sekmeden çıkılınca durur', async () => {
  const nav = await setup(() => new Promise(() => {}))
  await act(async () => mockSeen.onRefresh())
  expect(mockSeen.refreshing).toBe(true)
  await act(async () => nav.blur())
  expect(mockSeen.refreshing).toBe(false)
})
