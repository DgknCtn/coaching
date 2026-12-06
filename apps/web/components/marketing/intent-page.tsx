import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Check } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { Navbar } from '@/components/marketing/navbar'
import { Footer } from '@/components/marketing/footer'
import { FaqList } from '@/components/marketing/faq-list'
import { intentPage } from '@/lib/marketing/intent-pages'
import { siteUrl } from '@/lib/brand'
import { TRIAL_CTA_LABEL } from '@/lib/plans'
import { registerHref } from '@/lib/signup-source'

// Arama niyeti sayfalarının ortak görünümü (§6.3). İçerik
// lib/marketing/intent-pages.ts'te.

export function intentMetadata(slug: string): Metadata {
  const p = intentPage(slug)
  const path = `/${p.slug}`
  return {
    title: { absolute: p.title },
    description: p.description,
    alternates: { canonical: path },
    openGraph: { title: p.title, description: p.description, url: path, type: 'website' },
  }
}

export function IntentPage({ slug }: { slug: string }) {
  const p = intentPage(slug)
  const base = siteUrl()
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Ana sayfa', item: `${base}/` },
          { '@type': 'ListItem', position: 2, name: p.eyebrow, item: `${base}/${p.slug}` },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: p.faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      },
    ],
  }

  return (
    <>
      <Navbar />
      <main>
        <section className="px-6 pb-12 pt-28 md:pt-36">
          <div className="mx-auto max-w-3xl">
            <p className="text-sm font-medium text-primary">{p.eyebrow}</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{p.h1}</h1>
            <p className="mt-5 text-base leading-relaxed text-pretty text-muted-foreground sm:text-lg">{p.intro}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={registerHref('niyet')} className={buttonVariants({ size: 'lg' })}>
                {TRIAL_CTA_LABEL}
                <ArrowRight />
              </Link>
              <Link href="/demo" className={buttonVariants({ size: 'lg', variant: 'outline' })}>
                Demoyu gör
              </Link>
            </div>
          </div>
        </section>

        <section className="border-t px-6 py-14">
          <div className="mx-auto max-w-3xl space-y-12">
            {p.sections.map(s => (
              <div key={s.heading}>
                <h2 className="text-xl font-semibold tracking-tight">{s.heading}</h2>
                <p className="mt-3 leading-relaxed text-muted-foreground">{s.body}</p>
                {s.bullets && (
                  <ul className="mt-4 space-y-2">
                    {s.bullets.map(b => (
                      <li key={b} className="flex gap-2.5 text-sm">
                        <Check className="mt-0.5 size-4 shrink-0 text-success-foreground" aria-hidden />
                        <span className="text-muted-foreground">{b}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="border-t bg-muted/30 px-6 py-14">
          <div className="mx-auto max-w-3xl">
            <h2 className="text-xl font-semibold tracking-tight">Sık sorulanlar</h2>
            <FaqList items={p.faq} />
            <p className="mt-8 text-sm text-muted-foreground">
              Tüm özellikler için{' '}
              <Link href="/ozellikler" className="font-medium text-primary underline underline-offset-4">
                özellikler sayfasına
              </Link>{' '}
              bakın.
            </p>
          </div>
        </section>
      </main>
      <Footer />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
    </>
  )
}
