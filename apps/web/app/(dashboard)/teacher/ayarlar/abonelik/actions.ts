'use server'

import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { dbErrorToTr } from '@/lib/auth-errors'
import { trackFeature } from '@/lib/telemetry'
import { logAudit } from '@/lib/audit'
import { isSelfService, MAX_MONTHS } from '@/lib/billing/pricing'
import { initializeCheckoutForm } from '@/lib/billing/iyzico'
import { loadPurchaseOwner } from '@/lib/billing/owner'

// LİSANS SATIN ALMA.
//
// AKIŞ: sipariş aç (sunucu fiyatıyla) -> sağlayıcıda form oturumu aç ->
// kullanıcıyı barındırılan ödeme sayfasına gönder -> callback lisansı açar.
//
// TUTAR HİÇBİR AŞAMADA İSTEMCİDEN ALINMAZ. İstemci yalnız öğrenci sayısı
// ve süre söyler; fiyatı `create_billing_order` veritabanında hesaplar.
// Aksi hâlde 1 kuruşa 12 aylık lisans satın alınabilirdi.

export async function purchaseLicenseAction(
  studentCount: number,
  months: number
): Promise<{ error?: string; paymentPageUrl?: string }> {
  if (!Number.isInteger(studentCount) || !isSelfService(studentCount)) {
    return { error: 'Geçerli bir öğrenci sayısı girin.' }
  }
  if (!Number.isInteger(months) || months < 1 || months > MAX_MONTHS) {
    return { error: 'Süre 1 ile 12 ay arasında olmalı.' }
  }

  const supabase = await createClient()
  const owner = await loadPurchaseOwner(supabase)
  if (!owner) return { error: 'Bu işlemi yalnız çalışma alanı sahibi yapabilir.' }
  const { workspaceId } = owner

  const { data: order, error: orderError } = await supabase.rpc('create_billing_order', {
    p_workspace_id: workspaceId,
    p_student_count: studentCount,
    p_months: months,
  })

  if (orderError) return { error: dbErrorToTr(orderError.message) }

  const created = order as unknown as { order_id: string; gross_kurus: number }

  // Alıcı bilgisi: sağlayıcı bu alanları zorunlu tutuyor ama biz
  // öğretmenden TC kimlik ya da adres TOPLAMIYORUZ — dijital bir hizmet
  // için gereksiz kişisel veri ve KVKK'daki veri minimizasyonuna aykırı.
  // Gerçek fatura bilgisi e-arşiv tarafında, satış sonrası alınır.
  const [name, ...rest] = (owner.fullName || 'Kullanıcı').trim().split(/\s+/)
  const surname = rest.join(' ') || '-'

  const headerList = await headers()
  const ip =
    headerList.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    headerList.get('x-real-ip') ||
    '85.34.78.112'

  const appUrl = process.env.NEXT_PUBLIC_APP_URL
  if (!appUrl) {
    return { error: 'Uygulama adresi yapılandırılmamış; ödeme başlatılamıyor.' }
  }

  let session
  try {
    session = await initializeCheckoutForm({
      orderId: created.order_id,
      grossKurus: created.gross_kurus,
      planName: `${studentCount} öğrenci · ${months} ay lisans`,
      callbackUrl: `${appUrl.replace(/\/$/, '')}/api/billing/callback`,
      buyer: {
        id: workspaceId,
        name,
        surname,
        email: owner.email || 'bilinmiyor@example.com',
        identityNumber: '11111111111',
        registrationAddress: owner.workspaceName || 'Bilinmiyor',
        city: 'İstanbul',
        country: 'Turkey',
        ip,
      },
    })
  } catch (e) {
    // Ham hata metni kullanıcıya gösterilmez: yapılandırma ayrıntısı ve
    // anahtar adı sızdırabilir.
    console.error('[billing] lisans ödemesi başlatılamadı', e)
    return { error: 'Ödeme sayfası açılamadı. Lütfen biraz sonra tekrar deneyin.' }
  }

  if (session.status !== 'success' || !session.paymentPageUrl) {
    console.error('[billing] sağlayıcı formu reddetti', session.errorCode, session.errorMessage)
    return { error: 'Ödeme sayfası açılamadı. Lütfen biraz sonra tekrar deneyin.' }
  }

  // BELİRTEÇ YAZILMADAN ÖDEME SAYFASINA GEÇİLMEZ (068 · rapor bulgusu 2).
  //
  // ============================================================
  // NEDEN BU GÜNCELLEMENİN HATASI YUTULAMAZ
  //
  // Callback siparişi ÖNCELİKLE bu belirteçle buluyor. Güncelleme
  // sessizce başarısız olursa sıra şöyle işliyordu:
  //   1. Sağlayıcı ödeme sayfasını açıyor,
  //   2. belirtecin kaydı başarısız oluyor,
  //   3. kullanıcı ödemeyi yapıyor,
  //   4. gelen bildirim hiçbir siparişle eşleşmiyor.
  //
  // Yani para el değiştiriyor ama lisans açılmıyor. Ödeme sayfasına
  // gönderip sonra eşleştirememektense HİÇ göndermemek doğru takas:
  // ikincisinde kullanıcı yalnızca tekrar dener, birincisinde parası
  // gider.
  //
  // Sipariş 'failed' işaretlenir ki mutabakatta "açık kalmış" gibi
  // görünmesin — henüz hiçbir ödeme başlamadı.
  // ============================================================
  // Denetim K-01: belirteç sahibin dar fonksiyonuyla yazılır. Önceden
  // doğrudan UPDATE yapılıyordu; billing_orders'ta UPDATE politikası
  // olmadığı için RLS satırı HATA VERMEDEN eliyor, belirteç hiç
  // kaydedilmiyordu (callback her ödemede yedek yoldan eşleşiyordu).
  const { error: tokenError } = await supabase.rpc('attach_checkout_token', {
    p_order_id: created.order_id,
    p_token: session.token,
  })

  if (tokenError) {
    console.error('[billing] belirteç siparişe yazılamadı', tokenError)
    // fail_billing_order artık yalnız servis rolüne açık (163); sahip
    // ödemeye hiç gitmemiş kendi siparişini bu fonksiyonla kapatır.
    await supabase.rpc('abandon_own_billing_order', {
      p_order_id: created.order_id,
      p_reason: 'Ödeme belirteci kaydedilemedi',
    })
    return { error: 'Ödeme başlatılamadı. Lütfen biraz sonra tekrar deneyin.' }
  }

  await logAudit(supabase, {
    workspaceId,
    action: 'billing.checkout_started',
    entityType: 'billing_order',
    entityId: created.order_id,
    detail: { studentCount, months },
  })
  await trackFeature(supabase, workspaceId, 'billing.checkout_start')

  return { paymentPageUrl: session.paymentPageUrl }
}
