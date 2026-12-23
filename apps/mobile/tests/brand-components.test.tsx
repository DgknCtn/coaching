import { StyleSheet, type TextStyle, type ViewStyle } from 'react-native'
import * as Haptics from 'expo-haptics'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { brandColors, subjectColors } from '@iz/shared/design-tokens'
import { trailSentence, type TrailDay } from '@iz/shared/week-trail'
import { Celebration } from '@/ui/celebration'
import { FocusCard } from '@/ui/focus-card'
import { Mascot } from '@/ui/mascot'
import { WeekTrail } from '@/ui/week-trail'
import { WorkCard } from '@/ui/work-card'

// MARKA BİLEŞENLERİ (docs/mobil-ux-plan.md §4.3). Görünüş dev-ui
// galerisinde, burada davranış ve ekran okuyucu sözleşmesi.

const flat = <T,>(style: unknown) => StyleSheet.flatten(style as never) as T
const hidden = { includeHiddenElements: true }

const DAYS: TrailDay[] = [
  { date: '2026-12-21', total: 2, done: 2 },
  { date: '2026-12-22', total: 3, done: 1 },
  { date: '2026-12-23', total: 3, done: 1 },
  { date: '2026-12-24', total: 0, done: 0 },
  { date: '2026-12-25', total: 2, done: 0 },
  { date: '2026-12-26', total: 0, done: 0 },
  { date: '2026-12-27', total: 1, done: 0 },
]
const TODAY = '2026-12-23'

describe('WeekTrail', () => {
  test('ekran okuyucu haftayı tek cümlede duyar, gün adları ayrıca okunmaz', async () => {
    await render(<WeekTrail days={DAYS} today={TODAY} />)
    expect(screen.getByRole('image', { name: trailSentence(DAYS, TODAY) })).toBeTruthy()
    expect(screen.queryByText('Pzt')).toBeNull()
    expect(screen.getByText('Pzt', hidden)).toBeTruthy()
  })

  test('küçük boy aynı cümleyi taşır, gün adı yazmaz', async () => {
    await render(<WeekTrail days={DAYS} today={TODAY} size="sm" />)
    expect(screen.getByRole('image', { name: trailSentence(DAYS, TODAY) })).toBeTruthy()
    expect(screen.queryByText('Pzt', hidden)).toBeNull()
  })

  test('seçilebilir izde her gün kendi cümlesiyle bir düğme; dokunma alanı 48', async () => {
    const onSelect = jest.fn()
    await render(<WeekTrail days={DAYS} today={TODAY} selected={TODAY} onSelect={onSelect} />)
    const tue = screen.getByRole('button', { name: "Salı, 3 çalışmanın 1'i tamam" })
    expect(screen.getAllByRole('button')).toHaveLength(7)
    expect(screen.getByRole('button', { name: "Bugün, çarşamba, 3 çalışmanın 1'i tamam" }).props.accessibilityState).toEqual({ selected: true })
    expect(flat<ViewStyle>(tue.props.style).minHeight).toBeGreaterThanOrEqual(48)
    await fireEvent.press(tue)
    expect(onSelect).toHaveBeenCalledWith('2026-12-22')
  })

  test('gün yoksa hiçbir şey çizmez', async () => {
    await render(<WeekTrail days={[]} today={TODAY} />)
    expect(screen.toJSON()).toBeNull()
  })
})

describe('Mascot', () => {
  test('süs: ekran okuyucudan gizli; adı verilirse okunur', async () => {
    await render(
      <>
        <Mascot pose="wave" />
        <Mascot pose="cheer" label="Sincap seviniyor" />
      </>,
    )
    expect(screen.getAllByRole('image')).toHaveLength(1)
    expect(screen.getByLabelText('Sincap seviniyor')).toBeTruthy()
  })
})

describe('WorkCard', () => {
  const base = { subject: 'Matematik', title: 'TYT Soru Bankası', detail: 'Sayfa 40–52' }

  test('ders, kitap ve sayfa okunur; şerit dersin renginde', async () => {
    await render(<WorkCard {...base} done={false} onToggle={jest.fn()} testID="is" />)
    for (const t of ['Matematik', 'TYT Soru Bankası', 'Sayfa 40–52']) expect(screen.getByText(t)).toBeTruthy()
    expect(flat<ViewStyle>(screen.getByTestId('is-serit', hidden).props.style).backgroundColor).toBe(subjectColors.light.orange)
  })

  test('daire bir onay kutusu: durumunu söyler, dokunma alanı 48', async () => {
    const onToggle = jest.fn()
    await render(<WorkCard {...base} done={false} onToggle={onToggle} />)
    const box = screen.getByRole('checkbox', { name: 'TYT Soru Bankası, Sayfa 40–52: bitti' })
    expect(box.props.accessibilityState).toMatchObject({ checked: false })
    expect(flat<ViewStyle>(box.props.style)).toMatchObject({ width: 48, height: 48 })
    await fireEvent.press(box)
    expect(onToggle).toHaveBeenCalledWith(true)
  })

  test('biten iş üstü çizili; yazı soldurulmaz (AA)', async () => {
    await render(<WorkCard {...base} done onToggle={jest.fn()} testID="is" />)
    expect(flat<TextStyle>(screen.getByText('TYT Soru Bankası').props.style).textDecorationLine).toBe('line-through')
    expect(flat<ViewStyle>(screen.getByTestId('is').props.style).opacity ?? 1).toBe(1)
    expect(screen.getByRole('checkbox').props.accessibilityState).toMatchObject({ checked: true })
  })

  test('karta dokununca ayrıntı açılır, onay kutusu ayrıntıyı açmaz', async () => {
    const onOpen = jest.fn()
    const onToggle = jest.fn()
    await render(<WorkCard {...base} done={false} onToggle={onToggle} onOpen={onOpen} />)
    await fireEvent.press(screen.getByRole('button', { name: 'Matematik. TYT Soru Bankası, Sayfa 40–52. Ayrıntıyı aç' }))
    expect(onOpen).toHaveBeenCalledTimes(1)
    await fireEvent.press(screen.getByRole('checkbox'))
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(onToggle).toHaveBeenCalledTimes(1)
  })
})

describe('FocusCard', () => {
  test('tek ana iş: sayı, cümle ve düğme; dolu zemin', async () => {
    const onPress = jest.fn()
    await render(<FocusCard testID="odak" value="5" title="çalışma onayını bekliyor" action={{ label: 'Onayla', onPress }} />)
    expect(flat<ViewStyle>(screen.getByTestId('odak').props.style).backgroundColor).toBe(brandColors.light.celebrate)
    expect(flat<TextStyle>(screen.getByText('5').props.style).color).toBe(brandColors.light.celebrateForeground)
    await fireEvent.press(screen.getByRole('button', { name: 'Onayla' }))
    expect(onPress).toHaveBeenCalledTimes(1)
  })
})

describe('Celebration', () => {
  // Sahte saat testler arasında açılıp kapanmaz: Node 22'de (CI) gerçek saate
  // dönüldükten sonraki ilk çizim hiç bitmiyor.
  beforeAll(() => jest.useFakeTimers())
  afterAll(() => jest.useRealTimers())
  beforeEach(() => jest.mocked(Haptics.notificationAsync).mockClear())

  test('açılınca bir kez başarı titreşimi; "Devam" kapatır', async () => {
    const onClose = jest.fn()
    await render(<Celebration visible title="Bugünün izi tamam." message="3 çalışmanın hepsi bitti." onClose={onClose} />)
    expect(screen.getByRole('header', { name: 'Bugünün izi tamam.' })).toBeTruthy()
    expect(screen.getByText('3 çalışmanın hepsi bitti.')).toBeTruthy()
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1)
    await fireEvent.press(screen.getByRole('button', { name: 'Devam' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  test('6 saniye sonra kendiliğinden kapanır', async () => {
    const onClose = jest.fn()
    await render(<Celebration visible title="Bitti" onClose={onClose} />)
    await act(async () => jest.advanceTimersByTime(5900))
    expect(onClose).not.toHaveBeenCalled()
    await act(async () => jest.advanceTimersByTime(200))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  test('kapalıyken çizilmez, titreşmez', async () => {
    await render(<Celebration visible={false} title="Bitti" onClose={jest.fn()} />)
    expect(screen.queryByText('Bitti')).toBeNull()
    expect(Haptics.notificationAsync).not.toHaveBeenCalled()
  })
})
