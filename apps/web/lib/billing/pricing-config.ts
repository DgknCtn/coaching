import 'server-only'

import { unstable_cache } from 'next/cache'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createPublicClient } from '@/lib/supabase/public'
import { DEFAULT_PRICING, MAX_MONTHS, type PricingConfig } from '@/lib/billing/pricing'

// FİYAT AYARINI OKUR (185). Vitrin herkese açık olduğu için oturumsuz
// istemciyle; 5 dakika önbellekte, yönetici değiştirince 'pricing'
// etiketiyle hemen tazelenir. Okunamazsa ya da biçim bozuksa varsayılan
// döner — ödenecek tutar zaten SQL'de hesaplanıyor.

export const PRICING_CACHE_TAG = 'pricing'

/** Satırı doğrular; bozuksa null (çağıran varsayılana düşer). */
export function parsePricingRow(row: unknown): PricingConfig | null {
  if (!row || typeof row !== 'object') return null
  const r = row as { base_per_student_month_kurus?: unknown; duration_discounts?: unknown; volume_tiers?: unknown }
  const base = Number(r.base_per_student_month_kurus)
  if (!Number.isInteger(base) || base < 100) return null
  if (!Array.isArray(r.duration_discounts) || r.duration_discounts.length !== MAX_MONTHS) return null
  const durationDiscounts: Record<number, number> = {}
  for (let i = 0; i < MAX_MONTHS; i++) {
    const v = Number(r.duration_discounts[i])
    if (!Number.isInteger(v) || v < 0 || v > 90) return null
    durationDiscounts[i + 1] = v
  }
  if (!Array.isArray(r.volume_tiers) || r.volume_tiers.length === 0) return null
  const volumeDiscounts = r.volume_tiers.map(t => ({
    minStudents: Number((t as { min?: unknown }).min),
    percent: Number((t as { percent?: unknown }).percent),
  }))
  if (volumeDiscounts.some(t => !Number.isInteger(t.minStudents) || !Number.isInteger(t.percent))) return null
  return { basePerStudentMonthKurus: base, durationDiscounts, volumeDiscounts }
}

export const loadPricingConfig = unstable_cache(
  async (): Promise<PricingConfig> => {
    try {
      const { data, error } = await (createPublicClient() as unknown as SupabaseClient)
        .from('pricing_config')
        .select('base_per_student_month_kurus, duration_discounts, volume_tiers')
        .eq('id', 1)
        .maybeSingle()
      if (error || !data) return DEFAULT_PRICING
      return parsePricingRow(data) ?? DEFAULT_PRICING
    } catch {
      return DEFAULT_PRICING
    }
  },
  ['pricing-config'],
  { revalidate: 300, tags: [PRICING_CACHE_TAG] }
)
