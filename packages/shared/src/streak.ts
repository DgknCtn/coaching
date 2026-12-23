// ÇALIŞMA SERİSİ (mobil-ux-plan §8). Web ve mobil aynı sayıyı gösterir.
//
// Öğrencilerin çoğu reşit değil; seri baskı aracı değildir:
//   * günde 1 teslim yeter,
//   * açık işi olmayan gün (iş verilmedi, erken bitti, süresi doldu) bozmaz,
//   * haftada 1 kaçan gün kendiliğinden korunur; korunan gün sayıya eklenmez.

/** Bir çalışmanın seri için gereken üç günü, öğrencinin yerel takvimiyle (YYYY-MM-DD). */
export interface StreakWork {
  givenOn: string
  dueOn: string
  deliveredOn: string | null
}

export interface Streak {
  current: number
  /** "En uzun izin 12 gün." */
  longest: number
}

const DAY_MS = 86_400_000
const dayIndex = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS)
// 1 Ocak 1970 perşembeydi: +3 ile hafta pazartesi başlar.
const weekOf = (day: number) => Math.floor((day + 3) / 7)

export function workStreak(works: readonly StreakWork[], today: string): Streak {
  const now = dayIndex(today)
  const delivered = new Set<number>()
  // Açık iş: verildiği günden teslimine, teslim edilmediyse son gününe kadar.
  // Aralıklar uç noktalarıyla tutulur; gün gün dolaşırken toplanır.
  const edges = new Map<number, number>()
  const edge = (day: number, by: number) => edges.set(day, (edges.get(day) ?? 0) + by)
  for (const w of works) {
    const end = Math.min(dayIndex(w.dueOn), w.deliveredOn ? dayIndex(w.deliveredOn) : Infinity)
    const start = dayIndex(w.givenOn)
    if (w.deliveredOn) delivered.add(dayIndex(w.deliveredOn))
    if (end < start) continue
    edge(start, 1)
    edge(end + 1, -1)
  }
  if (delivered.size === 0) return { current: 0, longest: 0 }

  let open = 0
  let current = 0
  let longest = 0
  let protectedWeek: number | null = null
  for (let day = Math.min(...delivered, ...edges.keys()); day <= now; day++) {
    open += edges.get(day) ?? 0
    if (delivered.has(day)) {
      current += 1
      longest = Math.max(longest, current)
    } else if (day < now && open > 0 && current > 0) {
      if (protectedWeek === weekOf(day)) current = 0
      else protectedWeek = weekOf(day)
    }
  }
  return { current, longest }
}

/** Seri yoksa null: "0 gün" yazmak cezalandırıcı olurdu. */
export function streakText({ current, longest }: Streak): string | null {
  if (current > 0) return `${current} günlük iz`
  return longest > 0 ? `Yeni bir iz başlıyor. En uzun izin ${longest} gün.` : null
}

const MILESTONES = [3, 7, 14, 30, 60, 100]
export const isStreakMilestone = (days: number) => MILESTONES.includes(days)
