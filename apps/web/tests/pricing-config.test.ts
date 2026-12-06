import { describe, expect, it, vi } from 'vitest'
import { readRepo } from './helpers/repo'

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }))
import { DEFAULT_PRICING, quote, nextVolumeTier, type PricingConfig } from '@/lib/billing/pricing'
import { parsePricingRow } from '@/lib/billing/pricing-config'
import { pricingDraftError } from '@/lib/billing/pricing-validate'

// FİYAT YÖNETİMDEN DÜZENLENİR (185).

const row = {
  base_per_student_month_kurus: 100000,
  duration_discounts: [0, 10, 15, 18, 21, 25, 27, 28, 30, 32, 33, 35],
  volume_tiers: [
    { min: 1, percent: 0 }, { min: 5, percent: 5 }, { min: 10, percent: 10 },
    { min: 20, percent: 15 }, { min: 50, percent: 20 }, { min: 100, percent: 25 },
  ],
}

describe('fiyat ayarı', () => {
  it('tohum satırı koddaki varsayılanla birebir aynı', () => {
    expect(parsePricingRow(row)).toEqual(DEFAULT_PRICING)
  })

  it('bozuk satır reddedilir (çağıran varsayılana düşer)', () => {
    expect(parsePricingRow(null)).toBeNull()
    expect(parsePricingRow({ ...row, duration_discounts: [0, 10] })).toBeNull()
    expect(parsePricingRow({ ...row, base_per_student_month_kurus: 0 })).toBeNull()
    expect(parsePricingRow({ ...row, volume_tiers: [] })).toBeNull()
  })

  it('teklif ayardaki taban ve indirimlerle hesaplanır', () => {
    const cfg: PricingConfig = { ...DEFAULT_PRICING, basePerStudentMonthKurus: 150000 }
    expect(quote(1, 1, cfg).grossKurus).toBe(150000)
    expect(quote(10, 12, cfg).grossKurus).toBe(Math.round(150000 * 10 * 12 * 0.65 * 0.9))
    expect(quote(1, 1).grossKurus).toBe(100000)
    const tiers: PricingConfig = { ...DEFAULT_PRICING, volumeDiscounts: [{ minStudents: 1, percent: 0 }, { minStudents: 3, percent: 7 }] }
    expect(nextVolumeTier(2, tiers)).toEqual({ minStudents: 3, percent: 7, needed: 1 })
  })

  it('taslak kuralları SQL ile aynı', () => {
    expect(pricingDraftError(DEFAULT_PRICING)).toBeNull()
    expect(pricingDraftError({ ...DEFAULT_PRICING, basePerStudentMonthKurus: 50 })).toMatch(/Taban/)
    expect(pricingDraftError({ ...DEFAULT_PRICING, durationDiscounts: { ...DEFAULT_PRICING.durationDiscounts, 6: 5 } })).toMatch(/azalamaz/)
    expect(pricingDraftError({ ...DEFAULT_PRICING, volumeDiscounts: [{ minStudents: 2, percent: 0 }] })).toMatch(/1 öğrenciden/)
    expect(pricingDraftError({ ...DEFAULT_PRICING, volumeDiscounts: [{ minStudents: 1, percent: 10 }, { minStudents: 5, percent: 5 }] })).toMatch(/azalmayan/)
  })

  it('185: yazma yalnız yönetici fonksiyonuyla, gerekçeli ve kayıtlı', () => {
    const sql = readRepo('supabase/migrations/185_pricing_config.sql')
    expect(sql).toMatch(/REVOKE ALL ON public\.pricing_config FROM PUBLIC, anon, authenticated;/)
    expect(sql).toMatch(/GRANT SELECT ON public\.pricing_config TO anon, authenticated, service_role;/)
    const fn = sql.slice(sql.indexOf('FUNCTION public.admin_set_pricing'))
    expect(fn).toMatch(/is_platform_admin\(\)/)
    expect(fn).toMatch(/require_admin_reason\(p_reason\)/)
    expect(fn).toMatch(/record_admin_action\(\s*'pricing\.update'/)
  })

  it('vitrin, ödeme ekranları ve ön bilgilendirme ayarı okur', () => {
    for (const p of ['app/page.tsx', 'app/ozellikler/page.tsx', 'app/on-bilgilendirme/page.tsx', 'app/kurulum/odeme/page.tsx', 'app/(dashboard)/teacher/ayarlar/abonelik/page.tsx']) {
      expect(readRepo(`apps/web/${p}`), p).toMatch(/loadPricingConfig\(\)/)
    }
  })
})
