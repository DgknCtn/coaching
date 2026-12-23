import { render, screen } from '@testing-library/react-native'
import * as RN from 'react-native'
import { Button } from '@/ui/button'
import { ActionItem, ActionRow } from '@/ui/action-row'
import { SegmentedControl } from '@/ui/segmented-control'
import { MAX_FONT_SCALE } from '@iz/shared/design-tokens'

// P10d (plan §13): yazı %200'e kadar büyür; büyük yazıda düğme satırı alt alta.
// RN'nin jest ortamı fontScale'i varsayılan 2 verir ve dışa aktarım getter'ı
// spyOn'u etkisiz bırakır: kancanın kendi modülü sahtelenir.
const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))
const setScale = (fontScale: number) => mockDims.mockReturnValue({ width: 390, height: 844, scale: 3, fontScale })

const tree = () => (
  <ActionRow>
    <ActionItem>
      <Button label="Yapıldı" onPress={() => {}} />
    </ActionItem>
    <ActionItem>
      <Button label="Yapılmadı" onPress={() => {}} />
    </ActionItem>
  </ActionRow>
)
type Node = { props: { style?: unknown }; children: Node[] | null }
const root = () => screen.toJSON() as unknown as Node
const rowStyle = () => RN.StyleSheet.flatten(root().props.style as RN.StyleProp<RN.ViewStyle>) ?? {}
const itemStyle = () => RN.StyleSheet.flatten(root().children![0].props.style as RN.StyleProp<RN.ViewStyle>) ?? {}

beforeEach(() => setScale(1))

test('yazı büyütme sınırı %200', () => {
  expect(MAX_FONT_SCALE).toBe(2)
})

test('normal yazıda yan yana, eşit genişlik', async () => {
  setScale(1)
  await render(tree())
  expect(itemStyle()).toMatchObject({ flex: 1 })
  expect(rowStyle()).toMatchObject({ flexDirection: 'row' })
})

test('büyük yazıda alt alta; öğe flex taşımaz (çökme yok)', async () => {
  setScale(2)
  await render(tree())
  expect(itemStyle()).not.toHaveProperty('flex')
  expect(rowStyle()).not.toHaveProperty('flexDirection', 'row')
  expect(screen.getByRole('button', { name: 'Yapılmadı' })).toBeTruthy()
})

// Üç bölme yan yanayken büyük yazıda sözcük ortadan bölünüyordu ("Kendim-e").
test('bölmeli seçim büyük yazıda alt alta', async () => {
  const control = <SegmentedControl label="Tür" value="a" onChange={jest.fn()} options={[{ value: 'a', label: 'Çalışma' }, { value: 'b', label: 'Kendime' }]} />
  const { rerender } = await render(control)
  expect(rowStyle()).toMatchObject({ flexDirection: 'row' })
  expect(itemStyle()).toMatchObject({ flex: 1 })
  setScale(2)
  await rerender(control)
  await rerender(<SegmentedControl label="Tür" value="b" onChange={jest.fn()} options={[{ value: 'a', label: 'Çalışma' }, { value: 'b', label: 'Kendime' }]} />)
  expect(rowStyle()).not.toHaveProperty('flexDirection', 'row')
  expect(itemStyle()).not.toHaveProperty('flex')
})
