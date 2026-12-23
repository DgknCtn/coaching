import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { createGestureController, getByGestureTestId } from 'react-native-gesture-handler/jest-utils'

const mockReview = jest.fn((_v: { id: string; result: string }): Promise<unknown> => Promise.resolve({}))
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() } }))
jest.mock('expo-image', () => ({ Image: () => null }))
const card = (id: string, over: Record<string, unknown> = {}) => ({
  id, status: 'review', box: 1, next_review_on: '2000-01-01', subject: 'Matematik', topic: 'Türev', source: 'Kitap', page_ref: 's.4', reason: 'islem_hatasi',
  student_answer: 'B', correct_answer: 'C', solution_note: `Çözüm ${id}`, teacher_note: null, questionPhotoUrl: null, solutionPhotoUrl: null, ...over,
})
let mockMistakes: unknown[]
jest.mock('@/student/mistake-queries', () => ({
  useMistakes: () => ({ isPending: false, data: { mistakes: mockMistakes } }),
  useReviewMistake: () => ({ mutateAsync: mockReview }),
}))
import Review from '@/app/(student)/hata-tekrar'

const button = (name: string) => screen.getByRole('button', { name })
const answer = async (name: 'Bildim' | 'Bilemedim') => {
  await fireEvent.press(button('Cevabı göster'))
  await fireEvent.press(button(name))
}
async function swipe(translationX: number, velocityX: number) {
  const pan = createGestureController(getByGestureTestId('tekrar-kaydir'))
  await act(async () => {
    pan.begin()
    pan.activate({ translationX: 0, velocityX: 0 })
    pan.update({ translationX, velocityX })
    pan.end({ translationX, velocityX })
  })
}
beforeEach(() => {
  mockReview.mockReset().mockResolvedValue({})
  mockMistakes = [card('m1'), card('m2', { topic: 'Limit' }), card('m3', { topic: 'Optik', next_review_on: '2999-01-01' })]
})

test('cevap gizli başlar; vadesi gelmeyen sorulmaz', async () => {
  await render(<Review />, { wrapper: GestureHandlerRootView })
  expect(screen.getByText('1 / 2')).toBeTruthy()
  expect(screen.queryByText('Çözüm m1')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Bildim' })).toBeNull()
  await fireEvent.press(button('Cevabı göster'))
  expect(screen.getByText('Çözüm m1')).toBeTruthy()
  expect(screen.getByText('Senin cevabın B, doğrusu C')).toBeTruthy()
})

test('sıradaki kart sunucuyu beklemez; sonda kısa sonuç', async () => {
  mockReview.mockReturnValue(new Promise(() => {}))
  await render(<Review />, { wrapper: GestureHandlerRootView })
  await answer('Bildim')
  expect(mockReview).toHaveBeenCalledWith({ id: 'm1', result: 'knew' })
  expect(screen.getByText('2 / 2')).toBeTruthy()
  expect(screen.queryByText('Çözüm m2')).toBeNull()
  await answer('Bilemedim')
  expect(mockReview).toHaveBeenLastCalledWith({ id: 'm2', result: 'missed' })
  expect(screen.getByText('Bugünkü tekrar bitti')).toBeTruthy()
  expect(screen.getByText('1 bildin, 1 tanesi yarın yeniden karşına çıkacak.')).toBeTruthy()
})

test('kaydedilemeyen cevap sona döner, puana sayılmaz', async () => {
  mockReview.mockRejectedValueOnce(new Error('yok'))
  await render(<Review />, { wrapper: GestureHandlerRootView })
  await answer('Bildim')
  expect(screen.getByText('2 / 3')).toBeTruthy()
  await answer('Bildim')
  expect(screen.getByText('Türev')).toBeTruthy()
  await answer('Bildim')
  expect(screen.getByText('2 bildin. Hepsi daha seyrek karşına çıkacak.')).toBeTruthy()
})

test('kaydırma: sağa bildim, sola bilemedim; kısa çekiş saymaz', async () => {
  await render(<Review />, { wrapper: GestureHandlerRootView })
  await fireEvent.press(button('Cevabı göster'))
  await swipe(20, 0)
  expect(mockReview).not.toHaveBeenCalled()
  await swipe(400, 0)
  expect(mockReview).toHaveBeenLastCalledWith({ id: 'm1', result: 'knew' })
  await fireEvent.press(button('Cevabı göster'))
  await swipe(-40, -1500)
  expect(mockReview).toHaveBeenLastCalledWith({ id: 'm2', result: 'missed' })
})

test('hızla iki kez basmak tek cevap', async () => {
  await render(<Review />, { wrapper: GestureHandlerRootView })
  await fireEvent.press(button('Cevabı göster'))
  const knew = button('Bildim')
  await act(async () => {
    knew.props.onClick?.({ stopPropagation() {} })
    knew.props.onClick?.({ stopPropagation() {} })
  })
  expect(mockReview).toHaveBeenCalledTimes(1)
})

test('tekrar yoksa söyler', async () => {
  mockMistakes = []
  await render(<Review />, { wrapper: GestureHandlerRootView })
  expect(screen.getByText('Bugün tekrar edilecek hata yok')).toBeTruthy()
})
