import { fireEvent, render, screen } from '@testing-library/react-native'
import { CountField } from '@/ui/count-field'

// 30 soruyu "+" ile tek tek saymak yerine rakam klavyesi (web de öyle).
test.each([
  ['12', 12],
  ['3a', 3],
  ['', 0],
  ['5000', 1000],
])('"%s" → %d', async (text, expected) => {
  const onChange = jest.fn()
  await render(<CountField label="Doğru" value={7} onChange={onChange} />)
  await fireEvent.changeText(screen.getByLabelText('Doğru'), text)
  expect(onChange).toHaveBeenCalledWith(expected)
})

test('0 yer tutucudur: yazmaya başlayınca silinmesi gerekmez', async () => {
  await render(<CountField label="Yanlış" value={0} onChange={() => {}} />)
  expect(screen.getByLabelText('Yanlış').props.value).toBe('')
})
