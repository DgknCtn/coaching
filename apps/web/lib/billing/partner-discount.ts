import type { SupabaseClient } from '@supabase/supabase-js'
import type { PartnerDiscount } from './pricing'

// Ödeme ekranındaki partner indirimi (180). Uygunluk kuralı SQL'de tek
// yerde (workspace_partner_discount); sipariş oluşturma da aynısını
// çağırır, ekrandaki indirim ile tahsil edilen tutar ayrışamaz.
// Okunamazsa indirim gösterilmez — sipariş tutarı yine SQL'den gelir.
export async function loadPartnerDiscount(db: SupabaseClient, workspaceId: string): Promise<PartnerDiscount | null> {
  const { data, error } = await db.rpc('workspace_partner_discount', { p_workspace_id: workspaceId })
  if (error) {
    console.error('[billing] partner indirimi okunamadı:', error.message)
    return null
  }
  const d = data as { code?: unknown; rate?: unknown } | null
  if (!d || typeof d.code !== 'string') return null
  const rate = Number(d.rate)
  return Number.isFinite(rate) && rate > 0 ? { code: d.code, rate } : null
}
