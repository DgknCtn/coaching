import { act, renderHook, waitFor } from '@testing-library/react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'

let mockPermission = 'undetermined'
jest.mock('@/features/notifications-screen', () => ({ usePushPermission: () => [mockPermission] }))
import { forgetIntro, useIntro } from '@/student/intro-card'

// docs/mobil-ux-plan.md §5.4, §5.5: üç kart üst üste gösterilmez, oturum
// başına en çok biri; bildirim izni ancak ilk çalışma bitince istenir.

const seen = (...keys: string[]) => Promise.all(keys.map(k => AsyncStorage.setItem(k, '1')))
const WELCOME = 'pref.welcomeSeen.v1'
const TIPS = 'pref.tipsSeen.v1'
const settle = () => act(async () => void (await new Promise(r => setTimeout(r, 0))))

beforeEach(async () => {
  await AsyncStorage.clear()
  forgetIntro()
  mockPermission = 'undetermined'
})

test('ilk oturumda yalnız hoş geldin; kapanınca yerine başka kart çıkmaz', async () => {
  const { result, rerender } = await renderHook((acorns: number) => useIntro(acorns), { initialProps: 5 })
  await waitFor(() => expect(result.current).toBe('welcome'))
  await seen(WELCOME)
  await rerender(6)
  await settle()
  expect(result.current).toBe('welcome')
})

test('sonraki oturumda ipuçları', async () => {
  await seen(WELCOME)
  const { result } = await renderHook(() => useIntro(0))
  await waitFor(() => expect(result.current).toBe('tips'))
})

test('bildirim izni ilk çalışma bitince; bitmeden hiçbir kart yok', async () => {
  await seen(WELCOME, TIPS)
  const { result, rerender } = await renderHook((acorns: number) => useIntro(acorns), { initialProps: 0 })
  await settle()
  expect(result.current).toBeNull()
  await rerender(1)
  await waitFor(() => expect(result.current).toBe('push'))
})

test('izin zaten verilmişse ya da kart kapatılmışsa istenmez', async () => {
  await seen(WELCOME, TIPS)
  mockPermission = 'granted'
  const first = await renderHook(() => useIntro(3))
  await settle()
  expect(first.result.current).toBeNull()
  mockPermission = 'undetermined'
  await seen('push.promptDismissed.v1')
  const second = await renderHook(() => useIntro(3))
  await settle()
  expect(second.result.current).toBeNull()
})
