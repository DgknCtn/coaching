import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { Footer } from '@/components/marketing/footer'
import { FeatureDetailSection } from '@/components/marketing/features/detail-section'
import { FeatureWorkflow } from '@/components/marketing/features/feature-workflow'
import { Navbar } from '@/components/marketing/navbar'
import { SetupSection } from '@/components/marketing/setup-section'
import { StickyCta } from '@/components/marketing/sticky-cta'
import { siteUrl } from '@/lib/brand'
import { publicCategories } from '@/lib/features/catalog'

// BÜYÜK ÖZELLİĞİN KENDİ SAYFASI (web-ux-plan §3). İçerik katalogdan gelir.

export const dynamicParams = false
export const generateStaticParams = () => publicCategories().map(c => ({ slug: c.slug }))

const find = (slug: string) => publicCategories().find(c => c.slug === slug)

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = find((await params).slug)
  if (!c) return {}
  const url = `/ozellikler/${c.slug}`
  return {
    title: c.name,
    description: c.lead,
    alternates: { canonical: url },
    openGraph: { title: c.headline, description: c.lead, url, type: 'website' },
    twitter: { card: 'summary_large_image', title: c.headline, description: c.lead },
  }
}

export default async function FeaturePage({ params }: Props) {
  const c = find((await params).slug)
  if (!c) notFound()
  const base = siteUrl()
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Ana sayfa', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'Özellikler', item: `${base}/ozellikler` },
      { '@type': 'ListItem', position: 3, name: c.name, item: `${base}/ozellikler/${c.slug}` },
    ],
  }
  return (
    <div className="min-h-screen">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs) }} />
      <Navbar />
      <main className="pt-20">
        <div className="mx-auto max-w-6xl px-6">
          <Link href="/ozellikler" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary">
            <ArrowLeft aria-hidden className="size-4" /> Bütün özellikler
          </Link>
        </div>
        <FeatureDetailSection category={c} />
        {c.slug === 'odev-ve-haftalik-plan' && (
          <section aria-labelledby="akis-baslik" className="px-6 pb-16">
            <div className="mx-auto max-w-6xl">
              <h2 id="akis-baslik" className="text-2xl font-semibold tracking-tight">Baştan sona nasıl işler?</h2>
              <div className="mt-8"><FeatureWorkflow /></div>
            </div>
          </section>
        )}
        {c.slug === 'kitap-takibi' && <SetupSection />}
      </main>
      <Footer />
      <StickyCta />
    </div>
  )
}
