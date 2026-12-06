'use server'

import { revalidatePath, revalidateTag } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { dbErrorToTr } from '@/lib/auth-errors'
import { PRICING_CACHE_TAG } from '@/lib/billing/pricing-config'
import { MAX_MONTHS } from '@/lib/billing/pricing'

// Fiyat değişikliği (185). Yetki, kurallar ve yönetim kaydı RPC'nin
// İÇİNDE (admin_set_pricing); burada yalnız biçim ve önbellek tazeleme.

export async function savePricingAction(input: {
  baseKurus: number
  durations: number[]
  volume: { minStudents: number; percent: number }[]
  reason: string
}): Promise<{ error?: string }> {
  if (input.durations.length !== MAX_MONTHS) return { error: 'Süre indirimi 12 ayın her biri için girilmeli.' }
  const supabase = await createClient()
  const { error } = await supabase.rpc('admin_set_pricing' as never, {
    p_reason: input.reason,
    p_base_kurus: input.baseKurus,
    p_durations: input.durations,
    p_volume: input.volume.map(t => ({ min: t.minStudents, percent: t.percent })),
  } as never)
  if (error) return { error: dbErrorToTr(error.message) }
  // Vitrin, ödeme ekranları ve ön bilgilendirme formu yeni fiyatı hemen görsün.
  revalidateTag(PRICING_CACHE_TAG)
  revalidatePath('/', 'layout')
  return {}
}
