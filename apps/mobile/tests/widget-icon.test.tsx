import { Platform } from 'react-native'
import { fireEvent, render, screen } from '@testing-library/react-native'

const mockWidget = { updateSnapshot: jest.fn(), updateTimeline: jest.fn() }
jest.mock('@/widgets/today', () => ({ __esModule: true, default: mockWidget }))
const mockSet = jest.fn(async (n: string | null) => n)
jest.mock('expo-alternate-app-icons', () => ({
  supportsAlternateIcons: true,
  getAppIconName: () => null,
  setAlternateAppIcon: (n: string | null) => mockSet(n),
}))
import { readFileSync } from 'node:fs'
import { IconPicker } from '@/features/icon-picker'
import { clearQueryCache } from '@/lib/query'
import { clearWidget, syncWidget } from '@/widgets/sync'

const day = (date: string) => ({ date, title: 'Çarşamba', count: '1/2', line: '1 çalışma kaldı', streak: '', dots: [] })
const os = (v: 'ios' | 'android') => jest.replaceProperty(Platform, 'OS', v)
beforeEach(() => {
  clearWidget()
  jest.clearAllMocks()
})
afterEach(() => jest.restoreAllMocks())

test('iOS: bugün hemen, sonraki gün kendi gece yarısında', () => {
  os('ios')
  syncWidget([day('2026-12-23'), day('2026-12-24')])
  const entries = mockWidget.updateTimeline.mock.calls[0][0]
  expect(entries).toHaveLength(2)
  expect(entries[1].date).toEqual(new Date(2026, 11, 24))
})

test('Android: yalnız bugünün hâli yazılır', () => {
  os('android')
  syncWidget([day('2026-12-23'), day('2026-12-24')])
  syncWidget([day('2026-12-23'), day('2026-12-24')])
  expect(mockWidget.updateSnapshot).toHaveBeenCalledTimes(1)
  expect(mockWidget.updateSnapshot).toHaveBeenCalledWith(day('2026-12-23'))
  expect(mockWidget.updateTimeline).not.toHaveBeenCalled()
})

test('çıkışta sayı ve seri silinir', () => {
  os('android')
  syncWidget([day('2026-12-23')])
  clearWidget()
  expect(mockWidget.updateSnapshot).toHaveBeenCalledWith(expect.objectContaining({ count: '', streak: '', dots: [] }))
})

test('oturum hangi yoldan kapanırsa kapansın (SIGNED_OUT) widget boşalır', async () => {
  os('android')
  syncWidget([day('2026-12-23')])
  await clearQueryCache()
  expect(mockWidget.updateSnapshot).toHaveBeenLastCalledWith(expect.objectContaining({ count: '' }))
})

test('simge seçimi: seçili olan işaretli, ad yapılandırmada var', async () => {
  await render(<IconPicker />)
  expect(screen.getByRole('radio', { name: 'Krem' })).toBeChecked()
  await fireEvent.press(screen.getByRole('radio', { name: 'Gece' }))
  expect(mockSet).toHaveBeenCalledWith('Gece')
  expect(screen.getByRole('radio', { name: 'Gece' })).toBeChecked()
  const config = readFileSync('app.config.ts', 'utf8')
  for (const name of ['Gece', 'Seftali']) expect(config).toContain(`name: '${name}'`)
})
