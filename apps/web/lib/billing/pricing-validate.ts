import { MAX_MONTHS, type PricingConfig } from '@/lib/billing/pricing'

// Fiyat taslağının kuralları — admin_set_pricing (185) ile aynı. Sunucu
// yine denetler; bu, yöneticiyi kaydetmeden önce uyarmak için.
export function pricingDraftError(cfg: PricingConfig): string | null {
  const base = cfg.basePerStudentMonthKurus
  if (!Number.isInteger(base) || base < 100 || base > 100_000_000) {
    return 'Taban fiyat 1 ₺ ile 1.000.000 ₺ arasında olmalı.'
  }
  let prev = -1
  for (let m = 1; m <= MAX_MONTHS; m++) {
    const v = cfg.durationDiscounts[m]
    if (!Number.isInteger(v) || v < 0 || v > 90) return `${m} ay için süre indirimi 0 ile 90 arasında tam sayı olmalı.`
    if (v < prev) return `Süre indirimi azalamaz: ${m} ay, ${m - 1} aydan düşük.`
    prev = v
  }
  const tiers = cfg.volumeDiscounts
  if (tiers.length < 1 || tiers.length > 12) return 'Adet indirimi 1 ile 12 kademe arasında olmalı.'
  if (tiers[0].minStudents !== 1) return 'İlk kademe 1 öğrenciden başlamalı.'
  let prevMin = 0
  let prevPct = -1
  for (const t of tiers) {
    if (!Number.isInteger(t.minStudents) || !Number.isInteger(t.percent)) return 'Kademe değerleri tam sayı olmalı.'
    if (t.minStudents <= prevMin) return 'Kademe eşikleri artan sırada olmalı.'
    if (t.percent < 0 || t.percent > 90 || t.percent < prevPct) return 'Kademe yüzdeleri 0–90 arasında ve azalmayan olmalı.'
    prevMin = t.minStudents
    prevPct = t.percent
  }
  return null
}
