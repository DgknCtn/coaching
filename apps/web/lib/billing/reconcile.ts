import type { SupabaseClient } from '@supabase/supabase-js'
import type { CheckoutFormResult } from './iyzico'
import { applyCheckoutResult, type SettleDeps } from './settle'

// BELİRTEÇLİ AÇIK SİPARİŞLERİN MUTABAKATI (İnceleme raporu P0-3, 05.12.2026).
//
// Kullanıcı ödeme sayfasına ulaşmış (belirteç yazılmış) ama callback hiç
// gelmemişse sipariş sonsuza dek 'pending' kalıyordu: tarayıcı kapandı,
// ağ koptu, ya da kart çekildi ama dönüş yönlendirmesi kayboldu. Sonuncusu
// en pahalısı — para alınmış, abonelik açılmamış.
//
// Cron bu siparişlerin sonucunu SAĞLAYICIYA SORAR ve callback'in kullandığı
// aynı işleme yolundan (settle.ts) geçirir.
//
// NEDEN 1 SAAT BEKLENİYOR: ödeme formu belirteci sağlayıcıda ~30 dakika
// geçerli. Daha genç bir sipariş hâlâ ödeniyor olabilir; onu "başarısız"
// işaretlemek kullanıcının elindeki ödemeyi baltalamak olurdu.
//
// SORGU BAŞARISIZSA DOKUNULMAZ: ağ hatası "ödeme olmadı" demek değildir.
// Sipariş bir sonraki çalışmada yeniden denenir.
//
// SAĞLAYICI İSTEK DÜZEYİNDE HATA DÖNERSE (status !== 'success'; süresi
// dolmuş form, bulunamayan belirteç ama aynı zamanda geçici "sistem
// hatası") yanıt imzasızdır ve tek başına kesin değildir. Sipariş ancak
// 24 saati doldurunca, sağlayıcının gerekçesiyle kapanır; o zamana dek
// her çalışmada yeniden sorulur.

export const RECONCILE_MIN_AGE_MINUTES = 60
/** Tek çalışmada sağlayıcıya en fazla bu kadar istek — cron süresini korur. */
export const RECONCILE_BATCH = 20
/** İstek düzeyinde hata dönen sipariş bu yaştan sonra kapanır. */
export const RECONCILE_GIVE_UP_HOURS = 24

export interface ReconcileDeps extends SettleDeps {
  retrieve: (token: string) => Promise<CheckoutFormResult>
}

export interface ReconcileSummary {
  checked: number
  paid: number
  failed: number
  /** Sorgu başarısız ya da kayıt açılamadı — sonraki çalışmada yeniden. */
  pending: number
  error?: string
}

export async function reconcileTokenedOrders(
  db: SupabaseClient,
  deps: ReconcileDeps,
  now: Date = new Date()
): Promise<ReconcileSummary> {
  const summary: ReconcileSummary = { checked: 0, paid: 0, failed: 0, pending: 0 }
  const cutoff = new Date(now.getTime() - RECONCILE_MIN_AGE_MINUTES * 60_000).toISOString()

  const { data: orders, error } = await db
    .from('billing_orders')
    .select('id, gross_kurus, provider_token, created_at')
    .eq('status', 'pending')
    .not('provider_token', 'is', null)
    .lt('created_at', cutoff)
    .order('created_at', { ascending: true })
    .limit(RECONCILE_BATCH)
  if (error) return { ...summary, error: error.message }

  const giveUpBefore = now.getTime() - RECONCILE_GIVE_UP_HOURS * 3_600_000
  type Row = { id: string; gross_kurus: number; provider_token: string; created_at: string }
  for (const order of (orders ?? []) as Row[]) {
    summary.checked++
    let result: CheckoutFormResult
    try {
      result = await deps.retrieve(order.provider_token)
    } catch (e) {
      console.error('[billing/mutabakat] sonuç sorgulanamadı', { orderId: order.id, e })
      summary.pending++
      continue
    }
    if (result.status !== 'success') {
      if (new Date(order.created_at).getTime() >= giveUpBefore) {
        summary.pending++
        continue
      }
      await db.rpc('fail_billing_order', {
        p_order_id: order.id,
        p_reason: `Ödeme tamamlanmadı (sağlayıcı: ${result.errorMessage || 'yanıt yok'})`,
      })
      summary.failed++
      continue
    }
    summary[await applyCheckoutResult(db, order, result, deps)]++
  }

  return summary
}
