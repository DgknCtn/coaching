import 'server-only'

import { unstable_cache } from 'next/cache'
import type { SupabaseClient } from '@supabase/supabase-js'
import { DEFAULT_PACKAGES, parsePackageRows, parsePurchaseState, type LicensePackage, type PurchaseState } from '@iz/shared/license-packages'
import { createPublicClient } from '@/lib/supabase/public'
import { PRICING_CACHE_TAG } from './pricing-config'

/** Tablo ya da işlev henüz yok: 204 uygulanmamış. */
export function isMissingRelation(code: string | undefined): boolean {
  return code === 'PGRST205' || code === '42P01' || code === 'PGRST202'
}

export function packagesFromResponse(res: { data: unknown; error: { code?: string } | null }): LicensePackage[] | null {
  if (res.error) return isMissingRelation(res.error.code) ? null : DEFAULT_PACKAGES
  return parsePackageRows(res.data) ?? DEFAULT_PACKAGES
}

/**
 * Satıştaki paketler. NULL yalnız 204 uygulanmamışken döner: satış ekranları
 * o zamana dek eski (öğrenci × ay) seçimle çalışır. Geçici okuma hatasında
 * varsayılan paketler gösterilir; ödenecek tutarı zaten SQL belirler.
 */
export const loadPackages = unstable_cache(
  async (): Promise<LicensePackage[] | null> => {
    try {
      return packagesFromResponse(
        await (createPublicClient() as unknown as SupabaseClient)
          .from('license_packages')
          .select('student_limit, monthly_kurus, yearly_kurus')
      )
    } catch {
      return DEFAULT_PACKAGES
    }
  },
  ['license-packages'],
  { revalidate: 300, tags: [PRICING_CACHE_TAG] }
)

/** Sahibin satın alma durumu; süresi bitmiş alanda da okunur. Sahip değilse null. */
export async function loadPurchaseState(db: SupabaseClient, workspaceId: string): Promise<PurchaseState | null> {
  const { data, error } = await db.rpc('get_purchase_state', { p_workspace_id: workspaceId })
  if (error) {
    if (!isMissingRelation(error.code)) console.error('[billing] satın alma durumu okunamadı:', error.message)
    return null
  }
  return parsePurchaseState(data)
}
