import { isDue } from './srs'

// HATA DEFTERİ'NİN LİSTESİ (docs/mobil-ux-plan.md §6.2): ders süzgeci ve
// "sıradaki tekrar" cümlesi. Saf hesap.

/** Süzgecin seçenekleri: çok kayıtlı ders önce. */
export function subjectCounts(mistakes: { subject: string }[]): { subject: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const m of mistakes) counts.set(m.subject, (counts.get(m.subject) ?? 0) + 1)
  return [...counts].map(([subject, count]) => ({ subject, count })).sort((a, b) => b.count - a.count || a.subject.localeCompare(b.subject, 'tr'))
}

/** Bugünden sonraki ilk tekrar günü ve o gün kaç hata olduğu. */
export function nextReviewDay(mistakes: { status: string; next_review_on: string | null }[], today: string): { day: string; count: number } | null {
  const days = mistakes.flatMap(m => (m.status === 'review' && m.next_review_on && !isDue({ status: 'review', nextReviewOn: m.next_review_on }, today) ? [m.next_review_on] : []))
  if (days.length === 0) return null
  const day = days.reduce((a, b) => (a < b ? a : b))
  return { day, count: days.filter(d => d === day).length }
}
