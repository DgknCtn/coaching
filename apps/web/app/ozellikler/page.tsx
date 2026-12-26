import type { Metadata } from 'next'
import { ArrowRight } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { CommitmentsSection } from '@/components/marketing/commitments-section'
import { ComparisonSection } from '@/components/marketing/comparison-section'
import { FaqSection, FAQS } from '@/components/marketing/faq-section'
import { FeaturesSection } from '@/components/marketing/features-section'
import { CategoryList } from '@/components/marketing/features/category-list'
import { TrackInView, TrackOnMount, TrackedLink } from '@/components/marketing/features/tracking'
import { Footer } from '@/components/marketing/footer'
import { Navbar } from '@/components/marketing/navbar'
import { PricingSection } from '@/components/marketing/pricing-section'
import { PackagePricingSection } from '@/components/marketing/package-pricing-section'
import { loadPackages } from '@/lib/billing/packages'
import { StickyCta } from '@/components/marketing/sticky-cta'
import { TestimonialsSection } from '@/components/marketing/testimonials-section'
import { loadPricingConfig } from '@/lib/billing/pricing-config'
import { siteUrl } from '@/lib/brand'
import { categoryOf, publicFeatures } from '@/lib/features/catalog'
import { TRIAL_CTA_LABEL } from '@/lib/plans'
import { registerHref } from '@/lib/signup-source'

// İZ ÖZELLİKLERİ — Feature Showcase PRD (/ozellikler).
//
// Tüm içerik lib/features/catalog.ts'ten: yeni bir özellik `available`
// yapıldığında bu sayfa kendiliğinden güncellenir. Planlanan özellikler
// burada GÖRÜNMEZ (PRD Risk 2). Fiyat, anasayfadaki AYNI PricingSection —
// ikinci bir fiyat kaynağı yok (PRD §7.3 Section 16).

const TITLE = 'İZ Özellikleri | Öğrenci, Ödev ve Kitap Takibi'
const DESCRIPTION =
  'İZ ile öğrenci yönetimi, haftalık ödev planı, kitap takibi, veli paneli, görüşme ve finans süreçlerini tek platformda yönetin.'

export const metadata: Metadata = {
  // Kök düzenin "%s · İZ" şablonu başlığa ikinci kez marka eklemesin.
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: '/ozellikler' },
  openGraph: { title: TITLE, description: DESCRIPTION, url: '/ozellikler', type: 'website' },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
}

function StructuredData() {
  const base = siteUrl()
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Ana sayfa', item: `${base}/` },
          { '@type': 'ListItem', position: 2, name: 'Özellikler', item: `${base}/ozellikler` },
        ],
      },
      {
        '@type': 'ItemList',
        name: 'İZ özellikleri',
        itemListElement: publicFeatures().map((f, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: f.title,
          description: f.benefit,
          url: `${base}/ozellikler/${categoryOf(f).slug}#${f.slug}`,
        })),
      },
      {
        '@type': 'FAQPage',
        mainEntity: FAQS.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      },
    ],
  }
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />
}

export default async function FeaturesPage() {
  const [pricing, packages] = await Promise.all([loadPricingConfig(), loadPackages()])
  return (
    <div id="top" className="min-h-screen">
      <StructuredData />
      <TrackOnMount payload={{ event: 'features_page_view', page: 'features' }} />
      <Navbar />
      <main>
        <section className="bg-canvas-warm px-6 pb-16 pt-28 md:pb-20">
          <div className="mx-auto max-w-4xl">
            <h1 className="max-w-2xl text-4xl font-bold tracking-tight text-balance sm:text-5xl">Koçluğun tamamı tek yerde.</h1>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-pretty">
              Öğrenci, ödev, kitap, ders ve ödeme takibi. Birini seçin, uygulamadaki ekranını görün.
            </p>
            <div className="mt-8">
              <CategoryList />
            </div>
          </div>
        </section>

        <FeaturesSection />
        <TestimonialsSection />
        <CommitmentsSection />
        <ComparisonSection />
        <TrackInView payload={{ event: 'feature_pricing_view', page: 'features' }} />
        {packages ? <PackagePricingSection packages={packages} /> : <PricingSection pricing={pricing} />}
        <FaqSection items={FAQS} trackPage="features" />

        <div className="px-6 pb-24 text-center">
          <TrackedLink
            href={registerHref('ozellikler')}
            payload={{ event: 'feature_trial_click', cta: 'kapanis', page: 'features' }}
            className={buttonVariants({ size: 'lg', className: 'h-12 px-6 text-base' })}
          >
            {TRIAL_CTA_LABEL}
            <ArrowRight />
          </TrackedLink>
        </div>
      </main>
      <Footer />
      <StickyCta />
    </div>
  )
}
