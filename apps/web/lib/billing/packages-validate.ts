import type { LicensePackage } from '@iz/shared/license-packages'

/** admin_set_packages (204) ile aynı kurallar; kaydetmeden önce uyarmak için. */
export function packagesDraftError(packages: LicensePackage[]): string | null {
  let prevM = 0
  let prevY = 0
  for (const p of packages) {
    const n = `${p.studentLimit} öğrencilik paket`
    for (const v of [p.monthlyKurus, p.yearlyKurus]) {
      if (!Number.isInteger(v) || v < 100 || v > 1_000_000_000) return `${n}: fiyat 1 ₺ ile 10.000.000 ₺ arasında olmalı.`
    }
    if (p.yearlyKurus <= p.monthlyKurus || p.yearlyKurus > p.monthlyKurus * 12) {
      return `${n}: yıllık fiyat aylıktan yüksek, 12 aylık toplamdan düşük olmalı.`
    }
    if (p.monthlyKurus <= prevM || p.yearlyKurus <= prevY) return 'Büyük paket küçük paketten pahalı olmalı.'
    prevM = p.monthlyKurus
    prevY = p.yearlyKurus
  }
  return null
}
