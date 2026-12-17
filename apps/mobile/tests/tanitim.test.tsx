import { fireEvent, render, screen } from '@testing-library/react-native'

// Tanıtım (mağazadan indiren kişi için): ileri/geri gezinme, maddeler,
// son ekranda girişe geçiş; satış ifadesi yok (ayrıca web testi).
let mockRole: 'teacher' | 'student' | 'parent' = 'teacher'
const mockComplete = jest.fn()
jest.mock('@/lib/onboarding', () => ({
  useOnboardingRole: () => mockRole,
  onboarding: { complete: () => mockComplete() },
}))
import Intro from '@/app/(onboarding)/tanitim'
import { SLIDES } from '@/features/onboarding-copy'

beforeEach(() => jest.clearAllMocks())

test('öğretmen tanıtımı: ileri, geri, maddeler ve son ekranda girişe geçiş', async () => {
  mockRole = 'teacher'
  const slides = SLIDES.teacher
  await render(<Intro />)
  expect(screen.getByText(slides[0].title)).toBeTruthy()
  expect(screen.getByText(slides[0].points![0])).toBeTruthy()
  expect(screen.queryByRole('button', { name: '‹ Geri' })).toBeNull()

  await fireEvent.press(screen.getByRole('button', { name: 'Devam' }))
  expect(screen.getByText(slides[1].title)).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: '‹ Geri' }))
  expect(screen.getByText(slides[0].title)).toBeTruthy()

  for (let n = 1; n < slides.length; n++) await fireEvent.press(screen.getByRole('button', { name: 'Devam' }))
  expect(screen.getByText('Hesabınızla giriş yapın')).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: 'Girişe geç' }))
  expect(mockComplete).toHaveBeenCalledTimes(1)
})

test('"Atla" her ekranda tanıtımı bitirir', async () => {
  mockRole = 'parent'
  await render(<Intro />)
  await fireEvent.press(screen.getByRole('button', { name: 'Devam' }))
  await fireEvent.press(screen.getByRole('button', { name: 'Atla' }))
  expect(mockComplete).toHaveBeenCalledTimes(1)
})

test('her rolde en az 4 ekran, ekran başına en çok 3 madde', () => {
  for (const role of ['teacher', 'student', 'parent'] as const) {
    expect(SLIDES[role].length).toBeGreaterThanOrEqual(4)
    for (const s of SLIDES[role]) expect((s.points ?? []).length).toBeLessThanOrEqual(3)
  }
})
