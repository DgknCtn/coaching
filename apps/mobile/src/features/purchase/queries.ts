import { useQuery } from '@tanstack/react-query'

import { DEFAULT_PACKAGES, parsePackageRows, parsePurchaseState, type PurchaseState } from '@iz/shared/license-packages'
import { usePurchaseKey } from '@/lib/remote-config'
import { supabase } from '@/lib/supabase'

/** Plan durumu; yalnız sahibe dolu gelir. Satın alma kapalıyken okunmaz. */
export function usePurchaseState(workspaceId: string | undefined) {
  const key = usePurchaseKey()
  return useQuery({
    queryKey: ['purchase', 'state', workspaceId],
    enabled: !!key && !!workspaceId,
    // Diske yazılmaz, her açılışta okunur: bitmiş deneme "sürüyor" görünmesin.
    meta: { persist: false },
    staleTime: 0,
    refetchOnMount: 'always',
    queryFn: async (): Promise<PurchaseState | null> => {
      const { data, error } = await supabase.rpc('get_purchase_state', { p_workspace_id: workspaceId })
      if (error) throw error
      return parsePurchaseState(data)
    },
  })
}

export function usePackages() {
  return useQuery({
    queryKey: ['purchase', 'packages'],
    queryFn: async () => {
      const { data, error } = await supabase.from('license_packages').select('student_limit, monthly_kurus, yearly_kurus')
      if (error) throw error
      return parsePackageRows(data) ?? DEFAULT_PACKAGES
    },
  })
}

export const isPast = (iso: string | null, now = Date.now()) => !!iso && Date.parse(iso) <= now

// Satış gösterilir mi? Web'den ya da yöneticiden gelen süren planda hayır.
export function canBuy(s: PurchaseState, now = Date.now()): boolean {
  if (s.store) return true
  if (s.plan === 'trial') return true
  return s.plan === 'licensed' && isPast(s.licenseEndsAt, now)
}
