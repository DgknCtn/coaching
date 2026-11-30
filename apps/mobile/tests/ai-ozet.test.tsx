import { fireEvent, render, screen } from '@testing-library/react-native'

let mockConsent: boolean | undefined = false
const mockAccept = jest.fn()
const mockGenerate = jest.fn()
jest.mock('@/teacher/ai-queries', () => ({
  useAiConsent: () => ({ data: mockConsent }),
  useAcceptAiConsent: () => ({ mutate: mockAccept, isPending: false }),
  useAiSummary: () => ({ mutate: mockGenerate, isPending: false, variables: undefined }),
}))
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({ id: 'st' }), router: { canGoBack: () => false } }))
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }))
import AiSummary from '@/app/(teacher)/ai-ozet'

beforeEach(() => jest.clearAllMocks())

// Apple 5.1.2(i): sağlayıcı adı ve giden veri onaydan önce gösterilir;
// onay yokken üretim düğmesi yok.
test('onay yokken bilgilendirme görünür, üretim düğmesi yok', async () => {
  mockConsent = false
  await render(<AiSummary />)
  expect(screen.getByText(/Vercel AI Gateway aracılığıyla Anthropic \(Claude\) modeline/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Koç için haftalık özet' })).toBeNull()
  await fireEvent.press(screen.getByRole('button', { name: 'Anladım, onaylıyorum' }))
  expect(mockAccept).toHaveBeenCalled()
})

test('onaydan sonra özet istenir', async () => {
  mockConsent = true
  await render(<AiSummary />)
  await fireEvent.press(screen.getByRole('button', { name: 'Veli mesajı taslağı' }))
  expect(mockGenerate).toHaveBeenCalledWith({ studentId: 'st', kind: 'parent' }, expect.anything())
})
