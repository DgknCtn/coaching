'use server'

import { revalidatePath, revalidateTag } from 'next/cache'
import type { SupabaseClient } from '@supabase/supabase-js'
import { parsePackageRows, type LicensePackage } from '@iz/shared/license-packages'
import { createClient } from '@/lib/supabase/server'
import { dbErrorToTr } from '@/lib/auth-errors'
import { PRICING_CACHE_TAG } from '@/lib/billing/pricing-config'
import { MAX_MONTHS } from '@/lib/billing/pricing'
import { packagesDraftError } from '@/lib/billing/packages-validate'
import { changedPrices, configuredStores, pushStorePrices } from '@/lib/billing/store-prices'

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

/**
 * PAKET FİYATLARI (204). Sıra: yetki → mağazalar → web. Mağaza kabul
 * etmezse web fiyatı da değişmez; iki taraf ayrışmaz.
 */
export async function savePackagesAction(input: { packages: LicensePackage[]; reason: string }): Promise<{ error?: string }> {
  const draftError = packagesDraftError(input.packages)
  if (draftError) return { error: draftError }
  if (input.reason.trim().length < 10) return { error: 'Gerekçe en az 10 karakter olmalı.' }

  const supabase = (await createClient()) as unknown as SupabaseClient
  // Mağazaya yazan anahtar sunucuda: yetki SQL'den ÖNCE burada sorulmalı.
  const { data: isAdmin } = await supabase.rpc('is_platform_admin')
  if (isAdmin !== true) return { error: 'Bu işlem için yetkiniz yok.' }

  const stores = configuredStores()
  if (stores.length > 0) {
    const { data, error } = await supabase.from('license_packages').select('student_limit, monthly_kurus, yearly_kurus')
    const current = error ? null : parsePackageRows(data)
    if (!current) return { error: 'Güncel fiyatlar okunamadı, tekrar deneyin.' }
    const pushed = await pushStorePrices(stores, changedPrices(current, input.packages))
    if (pushed.error) return { error: pushed.error }
  }

  const { error } = await supabase.rpc('admin_set_packages', {
    p_reason: input.reason,
    p_packages: input.packages.map(p => ({ students: p.studentLimit, monthly: p.monthlyKurus, yearly: p.yearlyKurus })),
  })
  if (error) {
    const note = stores.length ? ' Mağaza fiyatları güncellendi, web fiyatı güncellenemedi; yeniden kaydedin.' : ''
    return { error: dbErrorToTr(error.message) + note }
  }
  revalidateTag(PRICING_CACHE_TAG)
  revalidatePath('/', 'layout')
  return {}
}
