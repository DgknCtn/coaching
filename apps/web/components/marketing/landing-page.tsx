import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { Mascot } from '@/components/shared/mascot'
import type { LicensePackage } from '@iz/shared/license-packages'
import type { PricingConfig } from '@/lib/billing/pricing'
import { BRAND } from '@/lib/brand'
import { TRIAL_CTA_LABEL } from '@/lib/plans'
import { registerHref } from '@/lib/signup-source'
import { ComparisonSection, HOME_COMPARISON } from './comparison-section'
import { FaqList } from './faq-list'
import { HOME_FAQS } from './faq-section'
import { Footer } from './footer'
import { FounderSection } from './founder-section'
import { HeroSection } from './hero-section'
import { LiveTrial } from './live-trial'
import { Navbar } from './navbar'
import { PricingSection } from './pricing-section'
import { PackagePricingSection } from './package-pricing-section'
import { SameWeek } from './same-week'
import { StickyCta } from './sticky-cta'

// ANA SAYFA (web-ux-plan §3): 7 bölüm, 700 kelimenin altı
// (tests/landing-home.test.ts). Buradan çıkan anlatım silinmedi:
// karşılaştırma tablosunun tamamı, ürün turu, kurulum ve bütün sorular
// /ozellikler'de.

export function LandingPage({ pricing, packages = null }: { pricing?: PricingConfig; packages?: LicensePackage[] | null } = {}) {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main>
        <HeroSection />
        <LiveTrial />
        <SameWeek />
        <ComparisonSection rows={HOME_COMPARISON} />
        <FounderSection />
        {packages ? <PackagePricingSection packages={packages} /> : <PricingSection pricing={pricing} />}
        <Closing />
      </main>
      <Footer />
      <StickyCta />
    </div>
  )
}

function Closing() {
  return (
    <section id="sss" className="scroll-mt-16 px-6 py-16 md:py-24">
      <div className="mx-auto max-w-3xl">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Sık sorulanlar</h2>
        <FaqList items={HOME_FAQS} trackPage="home" />
        <Link href="/ozellikler#sss" className={buttonVariants({ variant: 'link', className: 'mt-3 h-11 px-0' })}>
          Bütün sorular <ArrowRight />
        </Link>
      </div>
      <div className="mx-auto mt-14 flex max-w-5xl flex-col items-center gap-6 rounded-[28px] bg-canvas-warm px-6 pt-10 md:flex-row md:justify-between md:px-14 md:pt-0">
        <div className="text-center md:py-14 md:text-left">
          <p className="font-heading text-2xl font-semibold tracking-tight text-balance sm:text-3xl">{BRAND.name}&apos;i kendi öğrencilerinizle deneyin.</p>
          <Link href={registerHref('kapanis')} className={buttonVariants({ size: 'lg', className: 'mt-6 h-12 px-6 text-base' })}>
            {TRIAL_CTA_LABEL}
            <ArrowRight />
          </Link>
        </div>
        <Mascot pose="wave" height={220} className="self-end h-[180px] w-auto md:h-[220px]" />
      </div>
    </section>
  )
}
