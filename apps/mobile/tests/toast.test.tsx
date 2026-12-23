import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { View } from 'react-native'
import { toast, ToastHost } from '@/ui/toast'

// Android'de alt sayfa ayrı bir pencere: kökteki bildirim onun arkasında
// kalır. Sayfa kendi balonunu taşır; aynı bildirim iki kez görünmez.

beforeAll(() => jest.useFakeTimers())
afterAll(() => jest.useRealTimers())
beforeEach(() => act(async () => jest.runOnlyPendingTimers()))

const App = ({ sheet }: { sheet: boolean }) => (
  <View>
    <ToastHost />
    {sheet ? <ToastHost /> : null}
  </View>
)

test('bildirim görünür, süresi dolunca kapanır', async () => {
  await render(<App sheet={false} />)
  await act(async () => toast.success('Kaydedildi'))
  expect(screen.getByText('Kaydedildi')).toBeTruthy()
  await act(async () => jest.advanceTimersByTime(3000))
  expect(screen.queryByText('Kaydedildi')).toBeNull()
})

test('sayfa açıkken bildirim yalnız onda; sayfa kapanınca kalan süre kökte', async () => {
  const { rerender } = await render(<App sheet />)
  await act(async () => toast.success('Not kaydedildi'))
  expect(screen.getAllByText('Not kaydedildi')).toHaveLength(1)
  await rerender(<App sheet={false} />)
  expect(screen.getAllByText('Not kaydedildi')).toHaveLength(1)
  await act(async () => jest.advanceTimersByTime(3000))
  expect(screen.queryByText('Not kaydedildi')).toBeNull()
})

test('"Geri al" işi çağırır ve bildirimi kapatır', async () => {
  const undo = jest.fn()
  await render(<App sheet={false} />)
  await act(async () => toast.undo('Silindi', undo))
  await fireEvent.press(screen.getByText('Geri al'))
  expect(undo).toHaveBeenCalledTimes(1)
  expect(screen.queryByText('Silindi')).toBeNull()
})
