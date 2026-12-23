import { colors } from '@iz/shared/design-tokens'
import { setAccent } from '../plugins/with-android-accent'

// Android sistem pencerelerinin düğmeleri ("Vazgeç", "Arşivle") tema vurgu
// rengini kullanır; verilmezse Material'ın camgöbeğinde çıkıyor.
test('uygulama temasına vurgu rengi eklenir', () => {
  const theme = { $: { name: 'AppTheme', parent: 'Theme.AppCompat.DayNight.NoActionBar' }, item: [] as { _: string; $: { name: string } }[] }
  const xml = setAccent({ resources: { style: [theme] } })
  expect(xml.resources.style?.[0].item).toEqual([{ _: '@color/colorAccent', $: { name: 'colorAccent' } }])
})

test('renkler düğme rengiyle aynı', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const config = require('../app.config').default
  const [, options] = config.plugins.find((p: unknown) => Array.isArray(p) && p[0] === './plugins/with-android-accent')
  expect(options).toEqual({ light: colors.light.primary, dark: colors.dark.primary })
})
