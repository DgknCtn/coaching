import Link from 'next/link'
import { ArrowRight, Check } from 'lucide-react'
import { BOOK, NAME, studentWeek, TODAY } from '@iz/shared/demo-week'
import { buttonVariants } from '@/components/ui/button'
import { Mascot } from '@/components/shared/mascot'
import { WeekTrail } from '@/components/shared/week-trail'
import { TRIAL_CTA_LABEL } from '@/lib/plans'
import { registerHref } from '@/lib/signup-source'

// İLK EKRAN (web-ux-plan §3, referans 1): tek mesaj, iki düğme, tek güven
// satırı. Sağdaki sahne süstür; aynı iş bir alt bölümde gerçekten denenir.

export function HeroSection() {
  return (
    <section className="relative overflow-hidden bg-canvas-warm">
      <div className="mx-auto grid max-w-6xl items-center gap-8 px-6 pt-28 lg:min-h-[680px] lg:grid-cols-2 lg:pt-0">
        <div className="relative z-10 lg:pb-20 lg:pt-32">
          <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-5xl lg:text-[3.5rem] lg:leading-[1.05]">
            Kim ödevini yaptı, kim geride kaldı?
          </h1>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-pretty">
            Tek bakışta görün. Öğrenci telefonundan teslim eder, veli kendi ekranından izler.
          </p>
          <div className="mt-7 flex flex-col gap-2 sm:flex-row sm:items-center">
            <Link href={registerHref('hero')} className={buttonVariants({ size: 'lg', className: 'h-12 px-6 text-base' })}>
              {TRIAL_CTA_LABEL}
              <ArrowRight />
            </Link>
            <Link href="/demo" className={buttonVariants({ variant: 'ghost', size: 'lg', className: 'h-12 px-6 text-base text-primary' })}>
              Demoyu dene
            </Link>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">Kart istemiyoruz. Otomatik yenileme yok.</p>
        </div>

        <div aria-hidden className="relative mx-auto h-[330px] w-full max-w-lg sm:h-[430px] lg:h-auto lg:max-w-none lg:self-stretch">
          <div className="absolute -bottom-40 left-1/2 size-[440px] -translate-x-1/2 rounded-full bg-brand-surface sm:size-[620px] lg:-bottom-52 lg:left-0 lg:size-[760px] lg:translate-x-0" />
          <div className="absolute left-0 top-0 w-64 sm:left-auto -rotate-2 rounded-[20px] border bg-card p-4 shadow-lg sm:right-4 sm:w-72 lg:right-0 lg:top-28">
            <p className="text-sm text-muted-foreground">Elif&apos;in haftası</p>
            <WeekTrail days={studentWeek(1)} today={TODAY} className="mt-1" />
          </div>
          <div className="absolute z-10 hidden w-60 -rotate-3 rounded-[20px] border bg-card p-4 shadow-lg sm:-left-6 sm:top-36 sm:block lg:-left-8 lg:top-60">
            <p className="text-sm font-semibold">{NAME}</p>
            <p className="text-sm text-muted-foreground">{BOOK} · sayfa 42–48</p>
            <p className="mt-3 flex items-center justify-center gap-1.5 rounded-xl bg-success px-3 py-2 text-sm font-semibold text-white dark:text-background">
              <Check className="size-4" /> Onayla
            </p>
          </div>
          <Mascot pose="hold" height={360} priority className="absolute bottom-0 right-0 h-[200px] w-auto sm:h-[260px] lg:right-0 lg:h-[310px]" />
        </div>
      </div>
    </section>
  )
}
