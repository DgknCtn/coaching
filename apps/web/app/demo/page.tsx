import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { DemoTabs } from '@/components/marketing/demo/demo-tabs'
import { GuidedDemo } from '@/components/marketing/demo/guided-demo'
import { Footer } from '@/components/marketing/footer'
import { Navbar } from '@/components/marketing/navbar'
import { buttonVariants } from '@/components/ui/button'
import { BRAND } from '@/lib/brand'
import { registerHref } from '@/lib/signup-source'

export const metadata = {
  title: 'Demo',
  description: `${BRAND.name} uygulamasını kayıt olmadan keşfedin.`,
}

// DEMO (web-ux-plan §5): önce üç adımlı görev, serbest gezinti altta.
// "Canlı demo" denmez: ekranlar örnek veriyle çizilir.

export default function DemoPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1 px-6 pb-32 pt-28">
        <div className="mx-auto max-w-5xl">
          <h1 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">Üç adımda deneyin.</h1>
          <p className="mt-2 text-muted-foreground">Kayıt gerekmez. İsimler ve sayılar örnektir.</p>
          <div className="mt-8">
            <GuidedDemo />
          </div>
          <h2 className="mt-16 text-2xl font-semibold tracking-tight">Serbest gezin</h2>
          <p className="mb-6 mt-1 text-muted-foreground">Üç ekranı da örnek verilerle açabilirsiniz.</p>
          <DemoTabs />
        </div>
      </main>
      <Footer />
      <div className="sticky bottom-0 z-40 flex justify-center border-t bg-card/95 px-6 py-3 backdrop-blur">
        <Link href={registerHref('demo')} className={buttonVariants({ size: 'lg', className: 'h-12 w-full max-w-md text-base' })}>
          Kendi öğrencilerinizle deneyin <ArrowRight />
        </Link>
      </div>
    </div>
  )
}
