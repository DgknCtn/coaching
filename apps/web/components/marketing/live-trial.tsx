'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, RotateCcw } from 'lucide-react'
import { BOOK, NAME, studentWeek, TODAY } from '@iz/shared/demo-week'
import { Button, buttonVariants } from '@/components/ui/button'
import { WeekTrail } from '@/components/shared/week-trail'
import { track } from '@/lib/marketing/track'

// CANLI DENEME (web-ux-plan §3): ziyaretçi örnek teslimi onaylar, iz uzar.
// Mobil karşılamadaki denemeyle aynı hafta (@iz/shared/demo-week).

export function LiveTrial() {
  const [approved, setApproved] = useState(false)
  return (
    <section className="border-t px-6 py-16 md:py-24">
      <div className="mx-auto grid max-w-5xl items-center gap-10 md:grid-cols-2">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">Bir teslimi siz onaylayın.</h2>
          <p className="mt-3 leading-relaxed text-pretty text-muted-foreground">
            Öğrenci “Bitirdim” dediğinde iş size gelir. İlerlemeye yalnız onayladığınız çalışma sayılır.
          </p>
          <div className="mt-6 rounded-[20px] border bg-card p-5">
            <p className="font-semibold">{NAME}</p>
            <p className="text-sm text-muted-foreground">{BOOK} · sayfa 42–48</p>
            <p className="mt-2 text-sm">“46’daki son iki soruda takıldım.”</p>
            {approved ? (
              <div className="mt-4 flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-sm font-medium text-success-foreground">
                  <Check aria-hidden className="size-5" /> Onayladınız
                </p>
                <Button variant="ghost" className="h-11" onClick={() => setApproved(false)}>
                  <RotateCcw /> Geri al
                </Button>
              </div>
            ) : (
              <Button
                variant="success"
                className="mt-4 h-12 w-full text-base"
                onClick={() => {
                  setApproved(true)
                  track({ event: 'feature_cta_click', cta: 'deneme-onay', page: 'home' })
                }}
              >
                <Check /> Onayla
              </Button>
            )}
          </div>
        </div>
        <div className="rounded-[20px] border bg-card p-5 md:p-6">
          <p className="font-semibold">Elif&apos;in haftası</p>
          <WeekTrail key={String(approved)} days={studentWeek(approved ? 2 : 1)} today={TODAY} className="mx-auto mt-3" />
          <p aria-live="polite" className="mt-3 text-sm text-muted-foreground">
            {approved ? 'Perşembe tamam. Elif onayı kendi ekranında gördü.' : 'Perşembenin bir çalışması onayınızı bekliyor.'}
          </p>
          <Link href="/demo" className={buttonVariants({ variant: 'link', className: 'mt-2 h-11 px-0' })}>
            Sıradaki adım: ödev verin <ArrowRight />
          </Link>
        </div>
      </div>
    </section>
  )
}
