import { fireEvent, render, screen } from '@testing-library/react-native'
import { Avatar, avatarColor, initials } from '@/ui/avatar'
import { Badge, CountBadge } from '@/ui/badge'
import { Banner } from '@/ui/banner'
import { sparkPoints } from '@/ui/chart'
import { Dialog } from '@/ui/dialog'
import { EmptyState } from '@/ui/empty-state'
import { ErrorState } from '@/ui/error-state'
import { ListRow } from '@/ui/list-row'
import { PinInput } from '@/ui/pin-input'
import { ProgressBar, ProgressRing } from '@/ui/progress'
import { matchesTr, SearchBar } from '@/ui/search-bar'
import { SegmentedControl } from '@/ui/segmented-control'
import { SkeletonList } from '@/ui/skeleton'
import { Stepper } from '@/ui/stepper'
import { SwipeableRow } from '@/ui/swipeable-row'

// P1 bileşenleri: davranış + erişilebilirlik sözleşmesi.

test('avatar baş harfleri Türkçe büyük harf, renk addan sabit', async () => {
  expect(initials('ismail şahin')).toBe('İŞ')
  expect(initials('ayşe')).toBe('A')
  expect(initials('  ')).toBe('?')
  expect(avatarColor('Ayşe Yılmaz')).toBe(avatarColor('Ayşe Yılmaz'))
  await render(<Avatar name="Ali Veli" />)
  // Avatar süs: ekran okuyucudan gizli, adı satır zaten okur.
  expect(screen.getByText('AV', { includeHiddenElements: true })).toBeTruthy()
})

test('arama Türkçe duyarlı', () => {
  expect(matchesTr('IŞIL', 'ışıl')).toBe(true)
  expect(matchesTr('İsmail', 'ismail')).toBe(true)
  expect(matchesTr('Ayşe', 'ali')).toBe(false)
  expect(matchesTr('herhangi', '  ')).toBe(true)
})

test('arama kutusu temizlenir', async () => {
  const onChange = jest.fn()
  await render(<SearchBar value="ali" onChange={onChange} />)
  await fireEvent.press(screen.getByLabelText('Aramayı temizle'))
  expect(onChange).toHaveBeenCalledWith('')
})

test('PIN yalnız rakam alır, uzunlukta tamamlanır', async () => {
  const onChange = jest.fn()
  const onComplete = jest.fn()
  await render(<PinInput label="PIN" value="" onChange={onChange} onComplete={onComplete} length={4} />)
  await fireEvent.changeText(screen.getByLabelText('PIN, 4 haneli'), '1a2b34567')
  expect(onChange).toHaveBeenCalledWith('1234')
  expect(onComplete).toHaveBeenCalledWith('1234')
})

test('ilerleme değeri ekran okuyucuya yüzde', async () => {
  await render(
    <>
      <ProgressBar value={0.654} label="Bu hafta" />
      <ProgressRing value={2} label="Halka" />
    </>
  )
  expect(screen.getByLabelText('Bu hafta').props.accessibilityValue).toEqual({ min: 0, max: 100, now: 65 })
  expect(screen.getByLabelText('Halka').props.accessibilityValue.now).toBe(100)
})

test('segment seçimi', async () => {
  const onChange = jest.fn()
  await render(
    <SegmentedControl label="Bölüm" value="a" onChange={onChange} options={[{ value: 'a', label: 'Genel' }, { value: 'b', label: 'Ödevler' }]} />
  )
  await fireEvent.press(screen.getByText('Ödevler'))
  expect(onChange).toHaveBeenCalledWith('b')
  await fireEvent.press(screen.getByText('Genel'))
  expect(onChange).toHaveBeenCalledTimes(1)
})

test('yazarak onay: kelime girilmeden kalıcı sil açılmaz', async () => {
  const onConfirm = jest.fn()
  await render(<Dialog visible title="Sil" message="Geri alınamaz" confirmLabel="Kalıcı sil" destructive confirmText="SİL" onConfirm={onConfirm} onCancel={jest.fn()} />)
  await fireEvent.press(screen.getByRole('button', { name: 'Kalıcı sil' }))
  expect(onConfirm).not.toHaveBeenCalled()
  await fireEvent.changeText(screen.getByLabelText('Onaylamak için "SİL" yazın'), 'sil')
  await fireEvent.press(screen.getByRole('button', { name: 'Kalıcı sil' }))
  expect(onConfirm).toHaveBeenCalled()
})

test('boş, hata, rozet, bant, adım, iskelet metinleri', async () => {
  const retry = jest.fn()
  const add = jest.fn()
  await render(
    <>
      <EmptyState icon={{ ios: 'person', android: 'person' }} title="Henüz öğrenciniz yok" description="Ekleyin" action={{ label: 'Öğrenci ekle', onPress: add }} />
      <ErrorState onRetry={retry} />
      <Badge label="Bekliyor" tone="warning" />
      <CountBadge count={150} label="onay" />
      <CountBadge count={0} label="boş" />
      <Banner tone="warning" message="Bağlantı yok" />
      <Stepper steps={['Bilgiler', 'Sınav']} current={1} />
      <SkeletonList rows={1} />
    </>
  )
  await fireEvent.press(screen.getByRole('button', { name: 'Öğrenci ekle' }))
  await fireEvent.press(screen.getByRole('button', { name: 'Yeniden dene' }))
  expect(add).toHaveBeenCalled()
  expect(retry).toHaveBeenCalled()
  expect(screen.getByText('99+')).toBeTruthy()
  expect(screen.queryByLabelText('0 boş')).toBeNull()
  expect(screen.getByLabelText('Adım 2 / 2: Sınav')).toBeTruthy()
  expect(screen.getByLabelText('Yükleniyor')).toBeTruthy()
})

test('kaydırma eylemleri ekran okuyucu eylemi olarak da var', async () => {
  const archive = jest.fn()
  await render(
    <SwipeableRow label="Ayşe" actions={[{ label: 'Arşivle', tone: 'destructive', onPress: archive }]}>
      <ListRow title="Ayşe" />
    </SwipeableRow>
  )
  const row = screen.getByLabelText('Ayşe')
  expect(row.props.accessibilityActions).toEqual([{ name: 'Arşivle', label: 'Arşivle' }])
  await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'Arşivle' } })
  expect(archive).toHaveBeenCalled()
})

test('sparkline noktaları alan içinde', () => {
  const pts = sparkPoints([0, 5, 10], 100, 40).split(' ').map(p => p.split(',').map(Number))
  expect(pts).toHaveLength(3)
  for (const [x, y] of pts) {
    expect(x).toBeGreaterThanOrEqual(0)
    expect(x).toBeLessThanOrEqual(100)
    expect(y).toBeGreaterThanOrEqual(0)
    expect(y).toBeLessThanOrEqual(40)
  }
  expect(sparkPoints([], 100, 40)).toBe('')
})
