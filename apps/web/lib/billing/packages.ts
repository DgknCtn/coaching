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

function packagesFromResponse(res: { data: unknown; error: { code?: string; message?: string } | null }): LicensePackage[] | null {
  if (res.error && isMissingRelation(res.error.code)) return null
  const packages = res.error ? null : parsePackageRows(res.data)
  // Fırlatılan sonuç önbelleğe yazılmaz: bir anlık hata, koddaki yedek
  // fiyatı (canlıdakinden farklı olabilir) 5 dakika boyunca göstermesin.
  if (!packages) throw new Error(res.error?.message ?? 'paket listesi geçersiz')
  return packages
}

const cachedPackages = unstable_cache(
  async () =>
    packagesFromResponse(
      await (createPublicClient() as unknown as SupabaseClient)
        .from('license_packages')
        .select('student_limit, monthly_kurus, yearly_kurus')
    ),
  ['license-packages'],
  { revalidate: 300, tags: [PRICING_CACHE_TAG] }
)

/**
 * Satıştaki paketler. NULL yalnız 204 uygulanmamışken döner: satış ekranları
 * o zamana dek eski (öğrenci × ay) seçimle çalışır. Okunamazsa önce son
 * bilinen liste, o da yoksa yalnız bu istekte varsayılan gösterilir; ödenecek
 * tutarı zaten SQL belirler.
 */
export async function loadPackages(): Promise<LicensePackage[] | null> {
  try {
    return await cachedPackages()
  } catch (e) {
    console.error('[billing] paketler okunamadı:', (e as Error).message)
    return DEFAULT_PACKAGES
  }
}

/** Sahibin satın alma durumu; süresi bitmiş alanda da okunur. Sahip değilse null. */
export async function loadPurchaseState(db: SupabaseClient, workspaceId: string): Promise<PurchaseState | null> {
  const { data, error } = await db.rpc('get_purchase_state', { p_workspace_id: workspaceId })
  if (error) {
    if (!isMissingRelation(error.code)) console.error('[billing] satın alma durumu okunamadı:', error.message)
    return null
  }
  return parsePurchaseState(data)
}
