import { trailNodes, type TrailDay, type TrailState } from './week-trail'

// ANA EKRAN WIDGET'I (mobil-ux-plan U7): öğrencinin bugünü. Saf: metin burada
// hazırlanır, widget yalnız çizer. Ana ekranı herkes görebilir: ad, ders ya da
// kitap adı YAZILMAZ, yalnız sayı.

export interface WidgetDay {
  /** 'YYYY-MM-DD'; widget'ın bu günden itibaren göstereceği hâl. */
  date: string
  /** "Çarşamba": eski kalan widget bugünün işi sanılmasın. */
  title: string
  /** "2/4"; iş yoksa boş. */
  count: string
  line: string
  streak: string
  dots: TrailState[]
}

const capital = (s: string) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1)

function dayLine(d: TrailDay, isToday: boolean, waiting: number): string {
  if (d.total === 0) return waiting > 0 ? `Günü seçilmemiş ${waiting} çalışman var` : 'Bu güne iş yok'
  const left = d.total - d.done
  if (left <= 0) return 'Günün işi bitti'
  return isToday && d.done > 0 ? `${left} çalışma kaldı` : `${left} çalışma var`
}

const plusDay = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)

/**
 * Bugünden hafta sonuna gün gün hâl; sonuncusu haftanın ertesi günü. Seri
 * yalnız bugün yazılır: yarın sürüp sürmeyeceği bilinmez.
 */
export function widgetDays(input: { trail: readonly TrailDay[]; today: string; waiting: number; streak: number | null }): WidgetDay[] {
  const { trail, today, waiting, streak } = input
  const days = trail
    .filter(d => d.date >= today)
    .map(d => {
      const nodes = trailNodes(trail, d.date)
      return {
        date: d.date,
        title: capital(nodes.find(n => n.date === d.date)!.name),
        count: d.total > 0 ? `${d.done}/${d.total}` : '',
        line: dayLine(d, d.date === today, waiting),
        streak: d.date === today && streak && streak > 1 ? `${streak} günlük iz` : '',
        dots: nodes.map(n => n.state),
      }
    })
  const last = trail.at(-1)?.date
  const after = last && last >= today ? plusDay(last) : today
  return [...days, { ...WIDGET_EMPTY, date: after }]
}

export const WIDGET_EMPTY: Omit<WidgetDay, 'date'> = { title: 'İZ', count: '', line: 'Bugünün işini görmek için aç', streak: '', dots: [] }
