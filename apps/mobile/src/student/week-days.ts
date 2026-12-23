import type { HaftamDay } from '@iz/shared/haftam'

// 1 = Pazartesi (yükleyicinin `weekday` alanı).
const WEEKDAY = ['', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'] as const
const WEEKDAY_LONG = ['', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'] as const

/** "Bugün" ya da günün adı. */
export const dayName = (day: Pick<HaftamDay, 'date' | 'weekday'>, today: string) => (day.date === today ? 'Bugün' : WEEKDAY_LONG[day.weekday])

/**
 * İşin konabileceği günler: bugün ve sonrası. Geçmiş güne iş konmaz; iş
 * zaten geçmiş bir gündeyse o gün de seçili görünsün diye listede kalır.
 */
export function dayOptions(days: readonly Pick<HaftamDay, 'date' | 'weekday'>[], today: string, current: string | null = null) {
  return days
    .filter(d => d.date >= today || d.date === current)
    .map(d => ({ value: d.date, label: d.date === today ? 'Bugün' : WEEKDAY[d.weekday], spoken: d.date === today ? 'Bugün' : WEEKDAY_LONG[d.weekday] }))
}
