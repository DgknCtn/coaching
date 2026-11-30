import { fireEvent, render, screen } from '@testing-library/react-native'

const mockReview = jest.fn((_v: unknown, o?: { onSuccess?: () => void }) => o?.onSuccess?.())
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() } }))
jest.mock('expo-image', () => ({ Image: () => null }))
jest.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: jest.fn() }) }))
jest.mock('@/student/mistake-queries', () => ({
  useMistakes: () => ({
    isPending: false,
    dataUpdatedAt: 1,
    data: {
      mistakes: [
        {
          id: 'm1', status: 'review', next_review_on: '2000-01-01', subject: 'Matematik', topic: 'Türev',
          source: 'Kitap', page_ref: 's.4', reason: 'islem_hatasi', correct_answer: 'C', solution_note: 'Zincir kuralı',
          teacher_note: null, questionPhotoUrl: null, solutionPhotoUrl: null,
        },
        { id: 'm2', status: 'review', next_review_on: '2999-01-01', subject: 'Fizik', topic: null, source: null, page_ref: null, reason: 'dikkatsizlik', correct_answer: 'A', solution_note: null, teacher_note: null, questionPhotoUrl: null, solutionPhotoUrl: null },
      ],
    },
  }),
  useReviewMistake: () => ({ mutate: mockReview, isPending: false }),
}))
import Review from '@/app/(student)/hata-tekrar'

// Web tekrar oturumuyla aynı akış; yalnız vadesi gelen hata sorulur.
test('cevabı göster → bildim; vadesi gelmeyen sorulmaz', async () => {
  await render(<Review />)
  expect(screen.getByText('1 / 1')).toBeTruthy()
  expect(screen.queryByText('Fizik')).toBeNull()
  expect(screen.queryByText('Zincir kuralı')).toBeNull()
  await fireEvent.press(screen.getByRole('button', { name: 'Cevabı göster' }))
  expect(screen.getByText('Zincir kuralı')).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: 'Bildim' }))
  expect(mockReview).toHaveBeenCalledWith({ id: 'm1', result: 'knew' }, expect.anything())
  expect(screen.getByText('Bugünkü tekrar bitti')).toBeTruthy()
})
