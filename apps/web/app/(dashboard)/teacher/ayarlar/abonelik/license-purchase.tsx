'use client'

import type { LicensePackage } from '@iz/shared/license-packages'
import { LicenseConfigurator } from '@/components/billing/license-configurator'
import { PackagePicker } from '@/components/billing/package-picker'
import type { PackageChoice } from '@/lib/billing/package-choice'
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
  packages,
  initial = null,
}: {
  currentStudents: number
  partnerDiscount: PartnerDiscount | null
  pricing: PricingConfig
  /** null: 204 uygulanmamış, eski seçim gösterilir. */
  packages: LicensePackage[] | null
  initial?: PackageChoice | null
}) {
  if (packages) {
    return (
      <PackagePicker
        packages={packages}
        onPurchase={purchaseLicenseAction}
        activeStudents={currentStudents}
        initial={initial}
        partnerDiscount={partnerDiscount}
      />
    )
  }
  return (
    <LicenseConfigurator
      onPurchase={purchaseLicenseAction}
      currentStudents={currentStudents}
      partnerDiscount={partnerDiscount}
      pricing={pricing}
    />
  )
}
