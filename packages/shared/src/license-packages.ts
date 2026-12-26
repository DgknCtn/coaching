// PAKETLER: web ve mobil aynı paketleri aynı fiyatla satar (204).
//
// Fiyatın kaynağı veritabanındaki license_packages. Buradaki varsayılan
// yalnız tablo okunamadığında gösterilir; ödenecek tutarı web'de SQL,
// uygulamada mağaza belirler. Eşitlik: tests/packages-sql-parity.test.ts.

export type PackageMonths = 1 | 12

export interface LicensePackage {
  studentLimit: number
  /** Kuruş, KDV dahil. */
  monthlyKurus: number
  yearlyKurus: number
}

export const DEFAULT_PACKAGES: LicensePackage[] = [
  { studentLimit: 5, monthlyKurus: 475_000, yearlyKurus: 3_705_000 },
  { studentLimit: 10, monthlyKurus: 900_000, yearlyKurus: 7_020_000 },
  { studentLimit: 20, monthlyKurus: 1_700_000, yearlyKurus: 13_260_000 },
]

export function packagePriceKurus(pkg: LicensePackage, months: PackageMonths): number {
  return months === 12 ? pkg.yearlyKurus : pkg.monthlyKurus
}

/** Öğrencilerin sığdığı en küçük paket; hiçbiri yetmiyorsa null. */
export function packageForStudents(packages: LicensePackage[], students: number): LicensePackage | null {
  return packages.find(p => p.studentLimit >= students) ?? null
}

/** Yıllığın 12 aylık toplama göre kazancı; olduğundan büyük görünmesin diye aşağı yuvarlanır. */
export function yearlySavingPercent(pkg: LicensePackage): number {
  const total = pkg.monthlyKurus * 12
  return Math.max(0, Math.floor(((total - pkg.yearlyKurus) * 100) / total))
}

// MAĞAZA ÜRÜN KİMLİĞİ: App Store ve Google Play'de aynı ad. Yeni paket
// açılırken kod değişmez, sınır kimliğin içinden okunur.
export function productId(studentLimit: number, months: PackageMonths): string {
  return `iz_${studentLimit}_${months === 12 ? 'yillik' : 'aylik'}`
}

export function parseProductId(id: string): { studentLimit: number; months: PackageMonths } | null {
  const m = /^iz_([1-9]\d{0,2})_(aylik|yillik)(?::.*)?$/.exec(id)
  return m ? { studentLimit: Number(m[1]), months: m[2] === 'yillik' ? 12 : 1 } : null
}

export function parsePackageRows(rows: unknown): LicensePackage[] | null {
  if (!Array.isArray(rows) || rows.length === 0) return null
  const out = rows.map(r => ({
    studentLimit: Number(r?.student_limit),
    monthlyKurus: Number(r?.monthly_kurus),
    yearlyKurus: Number(r?.yearly_kurus),
  }))
  if (out.some(p => ![p.studentLimit, p.monthlyKurus, p.yearlyKurus].every(n => Number.isInteger(n) && n > 0))) return null
  return out.sort((a, b) => a.studentLimit - b.studentLimit)
}

export interface PurchaseState {
  plan: string
  studentLimit: number | null
  activeStudents: number
  trialEndsAt: string | null
  licenseEndsAt: string | null
  partnerDiscount: { code: string; rate: number } | null
  /** Süren mağaza aboneliği; yoksa null. */
  store: { store: 'app_store' | 'play_store'; studentLimit: number; months: number; expiresAt: string; willRenew: boolean } | null
}

/** get_purchase_state() yanıtı. Sahip olmayan için SQL null döner. */
export function parsePurchaseState(raw: unknown): PurchaseState | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const s = r.store as Record<string, unknown> | null
  const d = r.partner_discount as { code: string; rate: number | string } | null
  return {
    plan: String(r.plan),
    studentLimit: r.student_limit == null ? null : Number(r.student_limit),
    activeStudents: Number(r.active_students ?? 0),
    trialEndsAt: (r.trial_ends_at as string | null) ?? null,
    licenseEndsAt: (r.license_ends_at as string | null) ?? null,
    partnerDiscount: d ? { code: d.code, rate: Number(d.rate) } : null,
    store: s
      ? {
          store: s.store === 'play_store' ? 'play_store' : 'app_store',
          studentLimit: Number(s.student_count),
          months: Number(s.months),
          expiresAt: String(s.expires_at),
          willRenew: s.will_renew === true,
        }
      : null,
  }
}
