import type { SupabaseClient } from '@supabase/supabase-js'

// BELİRTEÇSİZ AÇIK SİPARİŞLER (İnceleme raporu P0-3, 05.12.2026).
//
// Ödeme başlatılıp sağlayıcı belirteci (provider_token) hiç yazılmamış
// sipariş, kullanıcının ödeme sayfasına ulaşmadığı anlamına gelir; iyzico
// tarafında karşılığı yoktur, callback hiç gelmeyecek. Yönetim paneli
// bunları "elle mutabakat gerekiyor" diye sonsuza dek sayıyordu.
//
// 24 saatten eski olanlar 'cancelled' olur ve gerekçesi yazılır. Belirteci
// OLAN bekleyen siparişe dokunulmaz: o tarafta ödeme sürüyor olabilir;
// onun mutabakatı sağlayıcıya sorularak yapılır (ayrı iş).

export const ABANDON_AFTER_HOURS = 24
export const ABANDON_REASON = 'odeme_baslatilmadi_24s'

export async function abandonTokenlessOrders(db: SupabaseClient, now: Date = new Date()): Promise<{ cancelled: number; error?: string }> {
  const cutoff = new Date(now.getTime() - ABANDON_AFTER_HOURS * 3_600_000).toISOString()
  const { data, error } = await db
    .from('billing_orders')
    .update({ status: 'cancelled', failure_reason: ABANDON_REASON, updated_at: now.toISOString() })
    .eq('status', 'pending')
    .is('provider_token', null)
    .lt('created_at', cutoff)
    .select('id')
  if (error) return { cancelled: 0, error: error.message }
  return { cancelled: (data ?? []).length }
}
