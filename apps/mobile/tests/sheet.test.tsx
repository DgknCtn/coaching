import { useState } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { createGestureController, getByGestureTestId } from 'react-native-gesture-handler/jest-utils'
import { Button } from '@/ui/button'
import { Sheet } from '@/ui/sheet'
import { Text } from '@/ui/text'

const onClose = jest.fn()
function Page({ open = true }: { open?: boolean }) {
  const [visible, setVisible] = useState(open)
  return (
    <>
      <Button label="Aç" onPress={() => setVisible(true)} />
      <Sheet
        visible={visible}
        title="Güne yerleştir"
        onClose={() => {
          onClose()
          setVisible(false)
        }}
      >
        <Text>Sayfanın içi</Text>
      </Sheet>
    </>
  )
}
/** Ölçülen yükseklik: sürükleme eşiği buna göre. */
const layout = () => fireEvent(screen.getByTestId('sayfa'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 400 } } })
async function drag(translationY: number, velocityY: number) {
  const pan = createGestureController(getByGestureTestId('sayfa-cek'))
  await act(async () => {
    pan.begin()
    pan.activate({ translationY: 0, velocityY: 0 })
    pan.update({ translationY, velocityY })
    pan.end({ translationY, velocityY })
  })
}

beforeEach(() => onClose.mockClear())

test('açılınca başlık ve içerik; "Kapat" ile içerik kalkar', async () => {
  await render(<Page open={false} />)
  expect(screen.queryByText('Sayfanın içi')).toBeNull()
  await fireEvent.press(screen.getByRole('button', { name: 'Aç' }))
  expect(screen.getByRole('header', { name: 'Güne yerleştir' })).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: 'Kapat' }))
  expect(onClose).toHaveBeenCalledTimes(1)
  expect(screen.queryByText('Sayfanın içi')).toBeNull()
})

test('aşağı fırlatınca kapanır; az çekip bırakınca açık kalır', async () => {
  await render(<Page />)
  await layout()
  await drag(40, 0)
  expect(onClose).not.toHaveBeenCalled()
  await drag(60, 1800)
  expect(onClose).toHaveBeenCalledTimes(1)
  expect(screen.queryByText('Sayfanın içi')).toBeNull()
})
