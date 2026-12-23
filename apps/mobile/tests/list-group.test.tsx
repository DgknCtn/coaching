import { fireEvent, render, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { IconButton } from '@/ui/icon-button'
import { ListGroup } from '@/ui/list-group'
import { ListRow } from '@/ui/list-row'
import { Switch } from '@/ui/switch'

const mockDims = jest.fn(() => ({ width: 390, height: 844, scale: 3, fontScale: 1 }))
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))

test('grup: başlık başlık rolünde, çizgi yalnız satırların arasında', async () => {
  await render(
    <ListGroup title="Hesap">
      {null}
      <ListRow title="Bir" />
      {false}
      <ListRow title="İki" />
    </ListGroup>
  )
  expect(screen.getByRole('header', { name: 'Hesap' })).toBeTruthy()
  expect(screen.getAllByTestId('ayrac')).toHaveLength(1)
})

test('bağlantı satırı adıyla ve açıklamasıyla tek öğe okunur', async () => {
  const open = jest.fn()
  await render(<ListRow role="link" title="Kitaplar" subtitle="Çalışma alanının kitapları" onPress={open} />)
  await fireEvent.press(screen.getByRole('link', { name: 'Kitaplar. Çalışma alanının kitapları' }))
  expect(open).toHaveBeenCalledTimes(1)
})

test('simge düğmesinin adı var', async () => {
  const go = jest.fn()
  await render(<IconButton icon={{ ios: 'chevron.left', android: 'chevron_left' }} label="Önceki ay" onPress={go} />)
  await fireEvent.press(screen.getByRole('button', { name: 'Önceki ay' }))
  expect(go).toHaveBeenCalledTimes(1)
})

test('büyük yazıda satırın açıklaması kesilmez', async () => {
  mockDims.mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 2 })
  await render(<ListRow title="Ayarlar" subtitle="Adınız, çalışma alanı adı, bildirimler ve şifre" />)
  expect(screen.getByText(/bildirimler ve şifre/).props.numberOfLines).toBeUndefined()
  mockDims.mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 })
  await render(<ListRow title="Ayarlar" subtitle="Adınız, çalışma alanı adı, bildirimler ve şifre" />)
  expect(screen.getByText(/bildirimler ve şifre/).props.numberOfLines).toBe(2)
})

test('anahtar satırın ortasında durur (iOS varsayılanı üste yaslar)', async () => {
  await render(<Switch accessibilityLabel="Biyometrik kilit" value={false} />)
  expect(StyleSheet.flatten(screen.getByRole('switch').props.style).alignSelf).toBe('center')
})
