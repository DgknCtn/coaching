import type { SupabaseClient } from '@supabase/supabase-js'

// PARTNER HAKEDİŞİNİN OLGUNLAŞMASI (180, ürün kararı 06.12.2026).
//
// Komisyon sipariş ödenince 'pending' doğar. 14 günlük iade süresi dolunca
// 'approved' (ödenebilir) olur; yönetim yalnız bunları ödendi
// işaretleyebilir. Kural ve süre SQL'de (approve_matured_commissions);
// burası yalnız cron'dan çağırır. İdempotent: aynı gün iki kez çalışması
// ikinci seferde 0 döner.
export async function approveMaturedCommissions(db: SupabaseClient): Promise<{ approved: number; error?: string }> {
  const { data, error } = await db.rpc('approve_matured_commissions')
  if (error) return { approved: 0, error: error.message }
  return { approved: Number(data ?? 0) }
}
