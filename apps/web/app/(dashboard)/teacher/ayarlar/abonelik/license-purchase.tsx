'use client'

import { LicenseConfigurator } from '@/components/billing/license-configurator'
import type { PartnerDiscount, PricingConfig } from '@/lib/billing/pricing'
import { purchaseLicenseAction } from './actions'

// Sunucu aksiyonunu yapılandırıcıya bağlayan ince katman.
//
// Yapılandırıcı `components/billing/` altında ve hangi aksiyonun
// çağrılacağını bilmiyor — aynı bileşen hem lisans sayfasında hem
// kurulum adımında kullanılıyor. Bağlama noktası burası.

export function LicensePurchase({
  currentStudents,
  partnerDiscount,
  pricing,
}: {
  currentStudents: number
  partnerDiscount: PartnerDiscount | null
  pricing: PricingConfig
}) {
  return (
    <LicenseConfigurator
      onPurchase={purchaseLicenseAction}
      currentStudents={currentStudents}
      partnerDiscount={partnerDiscount}
      pricing={pricing}
    />
  )
}
