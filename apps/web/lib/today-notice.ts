export type TodayNotice = 'trial' | 'quota' | 'setup' | 'stale'

/** Son günlerde deneme uyarısı her şeyin önüne geçer. */
const TRIAL_URGENT_DAYS = 3

/**
 * Bugün'de aynı anda en çok bir uyarı durur (web-ux-plan §7.1): deneme
 * bitiyor → kota → kurulum → diğer. Süresi bol deneme "diğer"dir; yoksa yeni
 * öğretmen yedi gün boyunca kurulum adımlarını göremezdi.
 */
export function pickTodayNotice(v: { trialDaysLeft: number | null; quota: boolean; setup: boolean; staleOverdue: number }): TodayNotice | null {
  if (v.trialDaysLeft !== null && v.trialDaysLeft <= TRIAL_URGENT_DAYS) return 'trial'
  if (v.quota) return 'quota'
  if (v.setup) return 'setup'
  if (v.trialDaysLeft !== null) return 'trial'
  return v.staleOverdue > 0 ? 'stale' : null
}
