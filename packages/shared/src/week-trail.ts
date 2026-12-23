// HAFTANIN İZİ (web-ux-plan §8, mobil-ux-plan §3): haftanın günlerini bağlayan
// kıvrımlı yol. Öğrencide, öğretmende ve velide AYNI hesap; web ve mobil
// yalnız çizer. Saf: tarihi kendisi okumaz, bugünü çağıran verir.
//
// Çizim dürüst olmak zorunda: hiç yapılmayan günün iki yanında iz yoktur,
// öğretmenin iş vermediği gün ise izi bozmaz.

import { countWithSuffix } from './work-summary'

export interface TrailDay {
  /** 'YYYY-MM-DD', öğrencinin yerel günü. */
  date: string
  total: number
  done: number
}

export type TrailState = 'done' | 'partial' | 'missed' | 'rest' | 'today' | 'ahead'

export interface TrailNode extends TrailDay {
  state: TrailState
  isToday: boolean
  /** "Per" */
  short: string
  /** "perşembe" */
  name: string
}

const NAMES = ['pazar', 'pazartesi', 'salı', 'çarşamba', 'perşembe', 'cuma', 'cumartesi']
const SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt']

function stateOf(d: TrailDay, today: string): TrailState {
  if (d.total > 0 && d.done >= d.total) return 'done'
  if (d.date === today) return 'today'
  if (d.date > today) return 'ahead'
  if (d.total === 0) return 'rest'
  return d.done > 0 ? 'partial' : 'missed'
}

export function trailNodes(days: readonly TrailDay[], today: string): TrailNode[] {
  return days.map(d => {
    const weekday = new Date(`${d.date}T00:00:00Z`).getUTCDay()
    return { ...d, state: stateOf(d, today), isToday: d.date === today, short: SHORT[weekday], name: NAMES[weekday] }
  })
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** "3 çalışmanın 1'i tamam" */
function share(d: TrailDay): string {
  if (d.done === 0) return `${d.total} çalışma var`
  if (d.total === 1) return '1 çalışma tamam'
  return `${d.total} çalışmanın ${d.done >= d.total ? 'hepsi' : countWithSuffix(d.done)} tamam`
}

/** Bir günün tek başına okunuşu: "Salı, 4 çalışmanın 2'si tamam" */
export function trailDayLabel(n: TrailNode): string {
  return `${capital(n.name)}, ${n.total > 0 ? share(n) : 'planlı çalışma yok'}`
}

/** "Pazartesi, salı bitti. Bugün perşembe, 3 çalışmanın 1'i tamam." */
export function trailSentence(days: readonly TrailDay[], today: string): string {
  const nodes = trailNodes(days, today)
  if (nodes.length === 0) return ''
  if (today < nodes[0].date) return `Hafta ${nodes[0].name} başlıyor.`

  const past = nodes.filter(n => n.date < today)
  const list = (state: TrailState, what: string) => {
    const names = past.filter(n => n.state === state).map(n => n.name)
    return names.length > 0 ? [`${capital(names.join(', '))} ${what}.`] : []
  }
  const now = nodes.find(n => n.isToday)
  return [
    ...list('done', 'bitti'),
    ...past.filter(n => n.state === 'partial').map(n => `${capital(n.name)} ${share(n)}.`),
    ...list('missed', 'boş geçti'),
    ...(now ? [`Bugün ${now.name}, ${now.total > 0 ? share(now) : 'planlı çalışma yok'}.`] : []),
  ].join(' ')
}

/**
 * İş, planlandığı güne sayılır. Günü seçilmeden (ya da haftanın dışına)
 * konan iş gönderildiyse gönderildiği güne iz bırakır; gönderilmediyse
 * hiçbir güne yazılmaz.
 */
export function weekTrailDays(
  dates: readonly string[],
  works: readonly { plannedForDate: string | null; deliveredOn: string | null }[]
): TrailDay[] {
  const days = new Map(dates.map(date => [date, { date, total: 0, done: 0 }]))
  for (const w of works) {
    const day = days.get(w.plannedForDate ?? '') ?? days.get(w.deliveredOn ?? '')
    if (!day) continue
    day.total += 1
    if (w.deliveredOn) day.done += 1
  }
  return [...days.values()]
}

// ---------------------------------------------------------------- çizim

export interface TrailPoint {
  x: number
  y: number
}

/** Referans çizimin yükseklikleri (docs/tasarim), 0 üst, 1 alt. */
const WAVE = [1, 0.36, 0.76, 0.12, 0.6, 0, 0.44]

/** Her gün eşit genişlikte bir sütunun ortasında; gün adları aynı sütunlara yazılır. */
export function trailPoints(count: number, box: { width: number; height: number; inset: number }): TrailPoint[] {
  const column = box.width / count
  return Array.from({ length: count }, (_, i) => ({
    x: column * (i + 0.5),
    y: box.inset + WAVE[i % WAVE.length] * (box.height - 2 * box.inset),
  }))
}

/** İki gün arasındaki yumuşak geçiş (SVG `d`). */
export function trailCurve(a: TrailPoint, b: TrailPoint): string {
  const mid = (a.x + b.x) / 2
  return `M${a.x} ${a.y}C${mid} ${a.y} ${mid} ${b.y} ${b.x} ${b.y}`
}

/** `trailCurve` uzunluğu: çizgi uzarken gereken ölçü. */
export function trailCurveLength(a: TrailPoint, b: TrailPoint): number {
  const mid = (a.x + b.x) / 2
  const at = (t: number): TrailPoint => {
    const u = 1 - t
    return {
      x: u ** 3 * a.x + 3 * u * t * mid + t ** 3 * b.x,
      y: (u ** 3 + 3 * u * u * t) * a.y + (3 * u * t * t + t ** 3) * b.y,
    }
  }
  let length = 0
  let prev = a
  for (let i = 1; i <= 24; i++) {
    const p = at(i / 24)
    length += Math.hypot(p.x - prev.x, p.y - prev.y)
    prev = p
  }
  return length
}

/** Dolu çizilecek aralıklar: `i`, i. günden sonrakine uzanan parçadır. */
export function trailSolidSegments(nodes: readonly TrailNode[]): number[] {
  const today = nodes.findIndex(n => n.isToday)
  // Bugün bu haftada değilse iz geçmiş günlerin sonuncusuna kadar sürer.
  const last = today >= 0 ? today : nodes.filter(n => n.state !== 'ahead').length - 1
  return nodes.flatMap((n, i) => (i < last && n.state !== 'missed' && nodes[i + 1].state !== 'missed' ? [i] : []))
}

/** İzin ucu: bugünün işi bitince yarına doğru yarım parça uzar. */
export function trailHead(nodes: readonly TrailNode[]): { from: number; reach: number } | null {
  const from = nodes.findIndex(n => n.isToday)
  if (from < 0) return null
  return { from, reach: nodes[from].state === 'done' && from < nodes.length - 1 ? 0.5 : 0 }
}
