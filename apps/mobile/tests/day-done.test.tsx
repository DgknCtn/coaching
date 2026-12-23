import { act, renderHook } from '@testing-library/react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { HaftamView } from '@iz/shared/loaders/haftam'
import * as StoreReview from 'expo-store-review'
import { useDayDone } from '@/student/day-done'
import { weekCard, weekDays, weekWork } from './helpers-week'

// Kutlama tek pencere: açık bir alt sayfa varken üstüne açılmaz, sayfa
// kapanınca çıkar (iOS iki pencereyi aynı anda sunamaz).

beforeAll(() => jest.useFakeTimers())
afterAll(() => jest.useRealTimers())
beforeEach(() => AsyncStorage.clear())

const view = (done: boolean) =>
  ({
    today: '2026-12-01',
    days: [{ ...weekDays[0], cards: [weekCard({ works: [weekWork('1', { submitted: done })], submitted: done })] }],
    unplanned: [],
    poolTasks: [],
  }) as unknown as HaftamView
const input = (done: boolean, waiting = false) => ({ view: view(done), pending: new Set<string>(), streak: { current: 4, longest: 4 }, studentId: 's1', waiting })
const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)))

test('sayfa açıkken bekler, kapanınca çıkar', async () => {
  const { result, rerender } = await renderHook((p: ReturnType<typeof input>) => useDayDone(p), { initialProps: input(false, true) })
  await rerender(input(true, true))
  await act(async () => result.current.workDone())
  await pass(3000)
  expect(result.current.visible).toBe(false)
  await rerender(input(true, false))
  await pass(1000)
  expect(result.current).toMatchObject({ visible: true, title: 'Bugünün işi bitti', message: '1 çalışma tamam. 4 günlük izin sürüyor.' })
  await act(async () => result.current.close())
  expect(result.current.visible).toBe(false)
})

test('sunucudan "bitti" sonra gelirse de çıkar (süreli ve maddeli görev)', async () => {
  const { result, rerender } = await renderHook((p: ReturnType<typeof input>) => useDayDone(p), { initialProps: input(false) })
  await act(async () => result.current.workDone())
  await pass(1000)
  expect(result.current.visible).toBe(false)
  await rerender(input(true))
  await pass(1000)
  expect(result.current.visible).toBe(true)
})

test('değerlendirme isteği yalnız 7 günlük izden sonra, kutlama kapanınca', async () => {
  for (const [current, times] of [[6, 0], [7, 1]] as const) {
    await AsyncStorage.clear()
    const p = (done: boolean) => ({ ...input(done), streak: { current, longest: current } })
    const { result, rerender, unmount } = await renderHook((x: ReturnType<typeof p>) => useDayDone(x), { initialProps: p(false) })
    await rerender(p(true))
    await act(async () => result.current.workDone())
    await pass(1000)
    expect(StoreReview.requestReview).toHaveBeenCalledTimes(0)
    await act(async () => result.current.close())
    await pass(1000)
    expect(StoreReview.requestReview).toHaveBeenCalledTimes(times)
    await unmount()
  }
})
