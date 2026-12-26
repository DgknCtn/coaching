'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check } from 'lucide-react'
import { DEFAULT_PACKAGES, type LicensePackage, type PackageMonths } from '@iz/shared/license-packages'
import { PackageOptions } from '@/components/billing/package-options'
import { buttonVariants } from '@/components/ui/button'
import { buyHref } from '@/lib/billing/package-choice'
import { BRAND, contactMailto } from '@/lib/brand'
import { PLAN_INCLUDED, TRIAL_CTA_LABEL, TRIAL_DAYS, TRIAL_STUDENT_LIMIT } from '@/lib/plans'
import { registerHref } from '@/lib/signup-source'
import { SectionHeading } from './section-heading'
import { GuaranteeStrip } from './guarantee-strip'

// FİYATLANDIRMA (204): sabit paketler. Mobil uygulama aynı paketleri aynı
// fiyatla satar. Seçenekler ödeme ekranıyla aynı bileşen.
export function PackagePricingSection({ packages = DEFAULT_PACKAGES }: { packages?: LicensePackage[] }) {
  const [months, setMonths] = useState<PackageMonths>(12)
  const [limit, setLimit] = useState(packages[0].studentLimit)
  const largest = packages[packages.length - 1].studentLimit

  return (
    <section id="fiyatlar" className="scroll-mt-16 border-y bg-muted/30 px-6 py-20 md:py-28">
      <div className="mx-auto max-w-5xl">
        <SectionHeading
          eyebrow="Fiyatlandırma"
          title="Öğrenci sayınıza uyan paketi seçin"
          description={`Bütün özellikler her pakette var, yalnız öğrenci sınırı değişir. Hemen satın alın ya da önce ${TRIAL_DAYS} gün ücretsiz deneyin.`}
        />

        <div className="mt-12 rounded-[20px] border bg-card p-6">
          <PackageOptions name="fiyat" packages={packages} months={months} onMonths={setMonths} selected={limit} onSelect={setLimit} />
          <p className="mt-4 text-sm text-muted-foreground">
            {months === 12
              ? 'Web’de yıllık tutar tek çekimle ödenir ve süre bitince kendiliğinden yenilenmez.'
              : 'Web’de her ay siz ödersiniz, süre bitince kendiliğinden yenilenmez.'}{' '}
            {largest} öğrenciden fazlası için{' '}
            <a
              href={contactMailto(`${BRAND.name}: ${largest} üzeri öğrenci için fiyat`)}
              className="underline underline-offset-4 hover:text-foreground"
            >
              bize yazın
            </a>
            .
          </p>
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Link href={buyHref({ studentLimit: limit, months })} className={buttonVariants({ size: 'lg', className: 'w-full' })}>
              Hemen satın al
              <ArrowRight />
            </Link>
            <Link href={registerHref('fiyat')} className={buttonVariants({ size: 'lg', variant: 'outline', className: 'w-full' })}>
              {TRIAL_CTA_LABEL}
            </Link>
          </div>
        </div>

        <div className="mt-6 rounded-[20px] border bg-card p-6">
          <h3 className="text-base font-semibold">Her pakette hepsi var</h3>
          <ul className="mt-5 grid grid-cols-1 gap-x-8 gap-y-2.5 md:grid-cols-2">
            {PLAN_INCLUDED.map(item => (
              <li key={item} className="flex gap-2.5 text-sm">
                <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-success-foreground" />
                <span className="text-muted-foreground">{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <GuaranteeStrip className="mt-8" />

        <p className="mt-4 text-center text-sm text-muted-foreground">
          {TRIAL_DAYS} günlük denemede en fazla {TRIAL_STUDENT_LIMIT} öğrenci ekleyebilirsiniz. Öğrenci ve veli hesapları
          ücretsizdir, yalnızca öğretmen tarafı ücretlendirilir.{' '}
          <Link href="/iade" className="underline underline-offset-4 hover:text-foreground">
            İade koşulları
          </Link>
        </p>
      </div>
    </section>
  )
}
