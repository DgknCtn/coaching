import { fireEvent, render, screen } from '@testing-library/react-native'

const mockReport = jest.fn()
jest.mock('@/lib/sentry', () => ({ reportError: (e: unknown) => mockReport(e) }))
import { ErrorScreen } from '@/features/error-screen'

// Genel hata ekranı: teknik ayrıntı göstermez, hatayı kaydeder, yeniden dener.
test('anlaşılır mesaj, kayıt ve yeniden dene', async () => {
  const retry = jest.fn(async () => {})
  const error = new Error('TypeError: cannot read property x of undefined')
  await render(<ErrorScreen error={error} retry={retry} />)
  expect(screen.getByText('Bir şeyler ters gitti')).toBeTruthy()
  expect(JSON.stringify(screen.toJSON())).not.toMatch(/TypeError|undefined/)
  expect(mockReport).toHaveBeenCalledWith(error)
  fireEvent.press(screen.getByRole('button', { name: 'Yeniden dene' }))
  expect(retry).toHaveBeenCalled()
})
