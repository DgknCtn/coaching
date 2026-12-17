import { useState } from 'react'
import { Text, TextInput } from 'react-native'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { ResetOnBlur } from '@/features/role-tabs'

// Simülatörde görüldü: gizli sekme olarak açılan form (Hata ekle) kaydedip
// dönünce bellekte kalıyordu; yeniden açınca önceki ders ve neden dolu
// geliyordu. Ekran odaktan çıkınca içerik sıfırlanır.
function Form() {
  const [v, setV] = useState('')
  return (
    <>
      <TextInput accessibilityLabel="Ders" value={v} onChangeText={setV} />
      <Text>{v || 'boş'}</Text>
    </>
  )
}

test('gizli ekran odaktan çıkınca form sıfırlanır', async () => {
  let blur: () => void = () => {}
  const navigation = {
    addListener: (e: string, fn: () => void) => {
      if (e === 'blur') blur = fn
      return () => {}
    },
  }
  await render(
    <ResetOnBlur navigation={navigation}>
      <Form />
    </ResetOnBlur>
  )
  await fireEvent.changeText(screen.getByLabelText('Ders'), 'Biyoloji')
  expect(screen.getByText('Biyoloji')).toBeTruthy()
  await act(async () => blur())
  expect(screen.getByText('boş')).toBeTruthy()
})
