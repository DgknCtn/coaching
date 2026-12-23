import { StyleSheet } from 'react-native'
import { render, screen } from '@testing-library/react-native'

const mockDims = jest.fn(() => ({ width: 390, height: 844, scale: 3, fontScale: 1 }))
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
import { Metrics } from '@/ui/metrics'

const items = [
  { label: 'Tamamlanan', value: 29 },
  { label: 'Genel ilerleme', value: '%14' },
]
const direction = (name: string) => StyleSheet.flatten(screen.getByLabelText(name).props.style).flexDirection

test('sayı ve etiketi tek öğe okunur', async () => {
  await render(<Metrics items={items} />)
  expect(screen.getByLabelText('Tamamlanan: 29')).toBeTruthy()
  expect(screen.getByLabelText('Genel ilerleme: %14')).toBeTruthy()
  expect(direction('Tamamlanan: 29')).toBeUndefined()
})

test('büyük yazıda etiket ve sayı aynı satırda durur (üç sütunda kelimeler bölünüyordu)', async () => {
  mockDims.mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 2 })
  await render(<Metrics items={items} />)
  expect(direction('Tamamlanan: 29')).toBe('row-reverse')
})
