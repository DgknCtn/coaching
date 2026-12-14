import { fireEvent, render, screen } from '@testing-library/react-native'
import * as WebBrowser from 'expo-web-browser'
import { WebOnlyHeader, WebOnlyLink } from '@/features/web-only'

// F5 → v1.1: "web panelinde" satırı doğru adresi uygulama içi tarayıcıda
// açar; satış, fiyat ya da abonelik dili yok (Apple 3.1.1).
const SALES = /satın|fiyat|₺|TL\b|abonelik|yükselt|plan seç|lisans al/i

test('dokununca web panelindeki sayfa açılır', async () => {
  await render(<WebOnlyLink title="Müfredat şablonları" body="Konu listeleri" path="/teacher/curriculum" icon={{ ios: 'list.bullet', android: 'list' }} />)
  fireEvent.press(screen.getByRole('link'))
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://api.test/teacher/curriculum')
})

test('başlık ve satırda satış dili yok', async () => {
  await render(
    <>
      <WebOnlyHeader />
      <WebOnlyLink title="Kitap yapısı ve eşleme" body="Bölümler ve kitap yedeği" path="teacher/books" icon={{ ios: 'book', android: 'book' }} />
    </>
  )
  expect(JSON.stringify(screen.toJSON())).not.toMatch(SALES)
  fireEvent.press(screen.getByRole('link'))
  expect(WebBrowser.openBrowserAsync).toHaveBeenLastCalledWith('https://api.test/teacher/books')
})
