import { prefs } from './prefs'

// DEĞERLENDİRME İSTEĞİ (docs/mobil-ux-plan.md §12): işletim sisteminin kendi
// penceresi, cihaz başına bir kez. Öğretmende 10. onaydan, öğrencide 7
// günlük izden sonra; hata sonrası asla.

const APPROVALS = 10
export const REVIEW_STREAK = 7

export async function askForReview() {
  try {
    if (await prefs.reviewAsked()) return
    // Gerekince yüklenir: modülü içermeyen eski derleme açılışta düşmesin.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const StoreReview: typeof import('expo-store-review') = require('expo-store-review')
    if (!(await StoreReview.hasAction())) return
    await prefs.setReviewAsked(true)
    await StoreReview.requestReview()
  } catch {
    // İstek açılamazsa kullanıcıya yansımaz.
  }
}

export async function countApproval() {
  const n = (await prefs.approvals()) + 1
  await prefs.setApprovals(n)
  if (n >= APPROVALS) await askForReview()
}
