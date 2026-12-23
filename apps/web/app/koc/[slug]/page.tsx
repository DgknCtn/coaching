import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BrandMark } from '@/components/shared/brand-mark'
import { CoachProfile } from '@/components/coach/coach-profile'
import { BRAND, contactMailto } from '@/lib/brand'
import { getCoachPage } from './load'
import { LeadForm } from './lead-form'

// KOÇ TANITIM SAYFASI (203). Koç yayından kaldırınca ya da hesabı
// kapanınca hemen kaybolmalı; bu yüzden önbelleğe alınmaz.
export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await getCoachPage((await params).slug)
  if (!page) return { title: 'Sayfa bulunamadı', robots: { index: false, follow: true } }
  const description = page.headline || `${page.displayName} ile ön görüşme isteyin.`
  return {
    title: page.displayName,
    description,
    alternates: { canonical: `/koc/${page.slug}` },
    openGraph: { type: 'profile', title: page.displayName, description, url: `/koc/${page.slug}` },
    twitter: { card: 'summary_large_image', title: page.displayName, description },
  }
}

export default async function CoachPublicPage({ params }: Props) {
  const page = await getCoachPage((await params).slug)
  if (!page) notFound()

  return (
    <div className="flex min-h-screen flex-col">
      <main className="mx-auto grid w-full max-w-5xl flex-1 grid-cols-1 items-start gap-10 px-6 py-12 md:py-20 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-16">
        <CoachProfile page={page} />
        <section aria-labelledby="on-gorusme" className="rounded-xl border bg-card p-6">
          <h2 id="on-gorusme" className="text-lg font-semibold">
            Ön görüşme isteyin
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Bilgilerinizi bırakın, {page.displayName} sizi arasın.</p>
          <LeadForm slug={page.slug} coachName={page.displayName} />
        </section>
      </main>
      <footer className="border-t">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-6 text-sm text-muted-foreground">
          <Link href="/" className="flex items-center gap-2 hover:text-foreground">
            <BrandMark size={24} />
            <span>Öğrencilerini {BRAND.name} ile takip ediyor</span>
          </Link>
          <a href={contactMailto(`Sayfa bildirimi: ${page.slug}`)} className="hover:text-foreground hover:underline">
            Bu sayfayı bildir
          </a>
        </div>
      </footer>
    </div>
  )
}
