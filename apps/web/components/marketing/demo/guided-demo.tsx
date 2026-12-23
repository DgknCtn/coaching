'use client'

import { useState } from 'react'
import { ArrowRight, Check, RotateCcw } from 'lucide-react'
import { BOOK, NAME, PAGE_RANGES, PARENT_TRAIL, PARENT_WEEK, studentWeek, TODAY } from '@iz/shared/demo-week'
import { parentWeekLines } from '@iz/shared/parent-week'
import { Button } from '@/components/ui/button'
import { WeekTrail } from '@/components/shared/week-trail'
import { track } from '@/lib/marketing/track'
import { cn } from '@/lib/utils'

// ÜÇ ADIMLI GÖREV (web-ux-plan §5): onayla → ödev ver → velinin gördüğü.
// Mobil karşılamayla aynı örnek hafta; hesap ve ağ gerekmez.

const TITLES = ['Teslimi onaylayın', 'Yeni ödev verin', 'Velinin gördüğünü görün'] as const

export function GuidedDemo() {
  const [step, setStep] = useState(0)
  const [pages, setPages] = useState<string>(PAGE_RANGES[0])
  const next = (cta: string) => {
    track({ event: 'feature_cta_click', cta, page: 'home' })
    setStep(s => s + 1)
  }
  return (
    <section aria-label="Üç adımda deneme" className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div className="rounded-[20px] border bg-card p-5 md:p-6" aria-live="polite">
        <p className="text-sm text-muted-foreground">{step + 1} / 3</p>
        <h2 className="mt-1 text-xl font-semibold">{TITLES[step]}</h2>
        {step === 0 && (
          <>
            <p className="mt-4 font-semibold">{NAME}</p>
            <p className="text-sm text-muted-foreground">{BOOK} · sayfa 42–48</p>
            <p className="mt-2 text-sm">“46’daki son iki soruda takıldım.”</p>
            <Button variant="success" className="mt-5 h-12 w-full text-base" onClick={() => next('demo-onay')}>
              <Check /> Onayla
            </Button>
          </>
        )}
        {step === 1 && (
          <>
            <p className="mt-4 font-semibold">{BOOK}</p>
            <div role="group" aria-label="Sayfa aralığı" className="mt-3 grid grid-cols-3 gap-2">
              {PAGE_RANGES.map(r => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={pages === r}
                  onClick={() => setPages(r)}
                  className={cn('min-h-12 rounded-xl border px-2 text-sm font-medium tabular-nums', pages === r ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-muted')}
                >
                  {r}
                </button>
              ))}
            </div>
            <Button className="mt-5 h-12 w-full text-base" onClick={() => next('demo-odev')}>
              Ödevi ver <ArrowRight />
            </Button>
          </>
        )}
        {step === 2 && (
          <>
            <p className="mt-4 text-lg font-semibold leading-snug">{parentWeekLines(NAME, PARENT_WEEK).line}</p>
            <p className="mt-2 text-sm text-muted-foreground">Veli yalnız onayladığınız çalışmaları görür. Size “ne durumda?” diye sormaz.</p>
            <Button variant="ghost" className="mt-5 h-11" onClick={() => setStep(0)}>
              <RotateCcw /> Baştan dene
            </Button>
          </>
        )}
      </div>
      <div className="rounded-[20px] bg-canvas-warm p-5 md:p-6">
        <p className="font-semibold">{step === 2 ? 'Velinin ekranı' : 'Elif’in haftası'}</p>
        <WeekTrail key={step} days={step === 0 ? studentWeek(1) : step === 1 ? studentWeek(2) : PARENT_TRAIL} today={TODAY} className="mx-auto mt-3" />
        <p className="mt-3 text-sm">
          {step === 0 && 'Perşembenin bir çalışması onayınızı bekliyor.'}
          {step === 1 && 'Perşembe tamam. Sırada yeni ödev var.'}
          {step === 2 && `Yeni ödev de haftada: sayfa ${pages}.`}
        </p>
      </div>
    </section>
  )
}
