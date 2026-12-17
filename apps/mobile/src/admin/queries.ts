import { useQuery } from '@tanstack/react-query'
import type { Overview, SystemStatus, UserCounts } from '@iz/shared/admin/types'
import { supabase } from '@/lib/supabase'

// YÖNETİCİ VERİSİ (P8). Web /admin ile aynı RPC'ler; her biri kendi içinde
// is_platform_admin() (bayrak + aal2, 177) denetler. Servis anahtarı yok:
// çağrı kullanıcının kendi oturumuyla. Veriler cihaza KALICI yazılmaz
// (meta.persist=false): yönetici verisi telefonda birikmez.

export async function adminRpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw error
  return data as T
}

export type AdminPanel = { overview: Overview | null; counts: UserCounts | null; system: SystemStatus | null }

export function useAdminPanel() {
  return useQuery({
    queryKey: ['admin', 'panel'],
    meta: { persist: false },
    queryFn: async (): Promise<AdminPanel> => {
      const [overview, counts, system] = await Promise.all([
        adminRpc<Overview[]>('admin_overview'),
        adminRpc<UserCounts[]>('admin_user_counts'),
        adminRpc<SystemStatus>('admin_system_status'),
      ])
      return { overview: overview?.[0] ?? null, counts: counts?.[0] ?? null, system: system ?? null }
    },
  })
}
