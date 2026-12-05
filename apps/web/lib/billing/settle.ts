import type { SupabaseClient } from '@supabase/supabase-js'
import type { CheckoutFormResult } from './iyzico'

// SAĞLAYICI SONUCUNU SİPARİŞE İŞLEME — callback ile mutabakat cron'unun
// ORTAK yolu (İnceleme raporu P0-3, 05.12.2026).
//
// İki giriş noktası aynı sonucu aynı kurallarla işlemeli: callback'te
// geçen bir ödeme mutabakatta reddedilirse (ya da tersi) aynı sipariş
// hangi yoldan geldiğine göre farklı sonuçlanırdı. Kurallar burada BİR
// kez yazılı:
//   1. İmza doğrulanmadan hiçbir sipariş 'paid' olmaz.
//   2. Sağlayıcı başarı demiyorsa sipariş 'failed' olur.
//   3. Ödenen tutar siparişin tutarıyla kuruşu kuruşuna eşleşmeli.
//   4. Para alındı ama kayıt açılamadıysa sipariş 'pending' KALIR ki
//      elle kapatılabilsin — sessizce başarısız yapılmaz.
//
// Sağlayıcıya özgü fonksiyonlar parametre olarak gelir; bu dosya
// 'server-only' zincirine girmeden test edilebilsin diye.

export type SettleOutcome = 'paid' | 'failed' | 'pending'

export interface SettleDeps {
  verify: (result: CheckoutFormResult) => boolean
  isSuccessful: (result: CheckoutFormResult) => boolean
}

export async function applyCheckoutResult(
  db: SupabaseClient,
  order: { id: string; gross_kurus: number },
  result: CheckoutFormResult,
  deps: SettleDeps
): Promise<SettleOutcome> {
  if (!deps.verify(result)) {
    console.error('[billing] İMZA DOĞRULANAMADI', { orderId: order.id })
    await db.rpc('fail_billing_order', {
      p_order_id: order.id,
      p_reason: 'Yanıt imzası doğrulanamadı',
    })
    return 'failed'
  }

  if (!deps.isSuccessful(result)) {
    await db.rpc('fail_billing_order', {
      p_order_id: order.id,
      p_reason: result.errorMessage || result.paymentStatus || 'Bilinmeyen hata',
    })
    return 'failed'
  }

  // TUTAR DOĞRULAMASI: imza geçerli olsa bile ödenen tutarın beklediğimiz
  // tutar olduğunu ayrıca kontrol ediyoruz. Sipariş açıldıktan sonra
  // sağlayıcı tarafında değiştirilmiş bir tutar, imzalı ve "başarılı"
  // görünürdü.
  const paidKurus = Math.round(Number(result.paidPrice) * 100)
  if (!Number.isFinite(paidKurus) || paidKurus !== order.gross_kurus) {
    console.error('[billing] TUTAR UYUŞMUYOR', {
      orderId: order.id,
      expected: order.gross_kurus,
      paid: paidKurus,
    })
    await db.rpc('fail_billing_order', {
      p_order_id: order.id,
      p_reason: `Tutar uyuşmuyor: beklenen ${order.gross_kurus}, ödenen ${paidKurus}`,
    })
    return 'failed'
  }

  const { error } = await db.rpc('settle_billing_order', {
    p_order_id: order.id,
    p_provider_payment_id: result.paymentId ?? null,
    p_provider_reference: null,
  })

  if (error) {
    // Para alındı ama abonelik açılamadı: bu, sessizce geçilemeyecek tek
    // durum. Sipariş 'pending' kalır ki elle kapatılabilsin.
    console.error('[billing] ÖDEME ALINDI AMA KAYIT AÇILAMADI', {
      orderId: order.id,
      paymentId: result.paymentId,
      error: error.message,
    })
    return 'pending'
  }

  return 'paid'
}
