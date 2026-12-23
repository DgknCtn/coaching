import { Appearance, Platform } from 'react-native'
import type { Widget } from 'expo-widgets'
import { WIDGET_EMPTY, type WidgetDay } from '@iz/shared/student-widget'

/** Gerekince yüklenir: widget modülünü içermeyen eski derleme düşmesin. */
function widget(): Widget<WidgetDay> | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require('./today') as { default: Widget<WidgetDay> }).default
  } catch {
    return null
  }
}

let last = ''

/** iOS günleri sırayla gösterir; Android'de zaman çizelgesi yok, bugün yazılır. */
export function syncWidget(days: readonly WidgetDay[]) {
  // Ekran her çizimde çağırabilir; aynı içerik yeniden
  // yazılmaz. Android renkleri yazarken seçer: tema değiştiyse yine yazılır.
  const key = `${Appearance.getColorScheme()} ${JSON.stringify(days)}`
  if (days.length === 0 || key === last) return
  last = key
  try {
    const w = widget()
    if (Platform.OS !== 'ios') return w?.updateSnapshot(days[0])
    // İlk hâl hemen; sonrakiler kendi gününün gece yarısında (yerel saat).
    w?.updateTimeline(days.map((props, i) => ({ date: i === 0 ? new Date() : new Date(`${props.date}T00:00:00`), props })))
  } catch {
    // Widget yan üründür; hatası uygulamaya yansımaz.
  }
}

/** Çıkışta: sonraki kişi öncekinin sayısını görmez. */
export const clearWidget = () => syncWidget([{ ...WIDGET_EMPTY, date: '' }])
