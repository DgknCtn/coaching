'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Check, ArrowRight, Users, CalendarRange } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BRAND, contactMailto } from '@/lib/brand'
import { PLAN_INCLUDED, TRIAL_CTA_LABEL, TRIAL_DAYS, TRIAL_STUDENT_LIMIT } from '@/lib/plans'
import {
  DEFAULT_PRICING,
  type PricingConfig,
  quote,
  isSelfService,
  formatKurus,
  formatKurusShort,
  MONTH_OPTIONS,
  MAX_SELF_SERVICE_STUDENTS,
} from '@/lib/billing/pricing'
import { SectionHeading } from './section-heading'
import { GuaranteeStrip } from './guarantee-strip'
import { registerHref } from '@/lib/signup-source'
import { formatPercent } from '@/lib/format'

// FİYATLANDIRMA — lisans hesaplayıcısı (058).
//
// ============================================================
// NEDEN KADEME KARTLARI DEĞİL HESAPLAYICI
//
// Önceki bölüm üç sabit kademe gösteriyordu (Başlangıç/Koç/Kurum).
// Yeni modelde fiyat öğrenci sayısı ve süreye göre sürekli değişiyor;
// üç kart bunu temsil edemez ve "acaba benim durumumda ne tutar?"
// sorusunu cevapsız bırakırdı.
//
// Hesaplayıcı bu soruyu ziyaretçi daha kaydolmadan cevaplıyor. Satın
// alma kararının önündeki en büyük belirsizlik fiyattır; onu vitrinde
// çözmek, kayıt sonrası kaybı azaltmanın en doğrudan yolu.
//
// Rakamlar lib/billing/pricing.ts'ten; ödeme ekranıyla aynı fonksiyon.
// Vitrinde başka, kasada başka tutar göstermek güveni bir kerede bitirir.
// ============================================================

const STUDENT_PRESETS = [5, 10, 20] as const

export function PricingSection({ pricing = DEFAULT_PRICING }: { pricing?: PricingConfig } = {}) {
  const [studentsInput, setStudentsInput] = useState('5')
  const [months, setMonths] = useState(12)

  const studentCount = Number.parseInt(studentsInput, 10)
  const valid = Number.isInteger(studentCount) && studentCount >= 1
  const selfService = valid && isSelfService(studentCount)

  const q = useMemo(
    () => (valid && selfService ? quote(studentCount, months, pricing) : null),
    [valid, selfService, studentCount, months, pricing]
  )

  return (
    <section
      id="fiyatlar"
      className="scroll-mt-16 border-y bg-muted/30 px-6 py-20 md:py-28"
    >
      <div className="mx-auto max-w-5xl">
        <SectionHeading
          eyebrow="Fiyatlandırma"
          title="Yalnız ihtiyacınız kadar ödeyin"
          description={`Öğrenci sayınızı ve kullanım sürenizi siz belirleyin. İkisi de arttıkça öğrenci başına maliyet düşer. Önce ${TRIAL_DAYS} gün ücretsiz deneyin.`}
        />

        <div className="mt-12 grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          {/* HESAPLAYICI */}
          <div className="rounded-[20px] border bg-card p-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pricing-students" className="flex items-center gap-1.5">
                  <Users className="size-3.5 text-muted-foreground" />
                  Öğrenci sayısı
                </Label>
                <Input
                  id="pricing-students"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_SELF_SERVICE_STUDENTS}
                  value={studentsInput}
                  onChange={(e) => setStudentsInput(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pricing-months" className="flex items-center gap-1.5">
                  <CalendarRange className="size-3.5 text-muted-foreground" />
                  Kullanım süresi
                </Label>
                <select
                  id="pricing-months"
                  value={months}
                  onChange={(e) => setMonths(Number(e.target.value))}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {MONTH_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m} Ay
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* HAZIR SEÇİMLER (İnceleme raporu §6.4): ziyaretçi sayı yazmadan
                üç yaygın ölçeğin fiyatını görür. Kademe kartı değil —
                hesaplayıcıyı doldurur, fiyat yine aynı fonksiyondan. */}
            <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Hazır öğrenci sayıları">
              {STUDENT_PRESETS.map((n) => {
                const selected = studentsInput === String(n)
                return (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setStudentsInput(String(n))}
                    className={
                      selected
                        ? 'rounded-full border border-foreground/30 bg-muted px-3 py-1 text-xs font-medium'
                        : 'rounded-full border px-3 py-1 text-xs text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                    }
                  >
                    {n} öğrenci
                  </button>
                )
              })}
            </div>

            {!valid ? (
              <p className="mt-6 text-sm text-muted-foreground">
                Geçerli bir öğrenci sayısı girin.
              </p>
            ) : !selfService ? (
              <div className="mt-6 rounded-md border border-primary/30 bg-primary/5 p-4">
                <p className="text-sm font-medium">
                  {MAX_SELF_SERVICE_STUDENTS} üzeri öğrenci için özel fiyatlandırma
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Bu ölçekte kurumsal koşullar ve sözleşme gerekiyor. Size uygun fiyatı
                  birlikte belirleyelim.
                </p>
                <a
                  href={contactMailto(`${BRAND.name} — kurumsal fiyat talebi`)}
                  className="mt-3 inline-block text-sm font-medium text-primary underline underline-offset-4"
                >
                  İletişime geç
                </a>
              </div>
            ) : (
              q && (
                <div className="mt-6 border-t pt-5">
                  {/* Önce öğrenci başına aylık; toplam hemen altında aynı
                      netlikte (§4). Toplam küçültülmez, saklanmaz. */}
                  <p className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-4xl font-semibold tracking-tight tabular-nums">{formatKurus(q.perStudentPerMonthKurus)}</span>
                    <span className="text-sm">öğrenci başına aylık</span>
                  </p>
                  <p className="mt-2 text-lg font-semibold tabular-nums">
                    Toplam {formatKurus(q.grossKurus)} <span className="text-sm font-normal">KDV dahil, tek çekim</span>
                  </p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {`${studentCount} öğrenciyle ${months} ay kullanırsınız, süre bitince kendiliğinden yenilenmez.`}
                  </p>

                  {q.totalDiscountPercent > 0 && (
                    <p className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                      <span className="rounded-sm bg-success-subtle px-2 py-0.5 text-xs font-medium text-success-foreground">
                        {formatPercent(q.totalDiscountPercent)} indirim
                      </span>
                      {/* ÜSTÜ ÇİZİLİ FİYAT YOK (İnceleme raporu §6.2): "liste
                          fiyatı" hiç uygulanmış bir fiyat değil, 1 öğrenci ·
                          1 ay birim fiyatının çarpımı. Haksız Ticari
                          Uygulamalar Yönetmeliği üstü çizili fiyatın son 30
                          günde uygulanmış olmasını ister; indirim bu yüzden
                          kaynağıyla ve tutarıyla yazılıyor. */}
                      <span className="text-muted-foreground">
                        Öğrenci sayısı ve süre indirimi:{' '}
                        <span className="tabular-nums">
                          {formatKurusShort(q.listGrossKurus - q.grossKurus)}
                        </span>
                      </span>
                    </p>
                  )}

                  <Link
                    href={registerHref('fiyat')}
                    className={buttonVariants({ size: 'lg', className: 'mt-6 w-full' })}
                  >
                    {TRIAL_CTA_LABEL}
                    <ArrowRight />
                  </Link>
                </div>
              )
            )}
          </div>

          {/* KAPSAM — her lisansta ne var.
              Kademe olmadığı için "hangi özellik hangi pakette" sorusu da
              yok: HER ŞEY her lisansta. Bunu açıkça yazmak, kademeli
              rakiplere karşı en güçlü satış argümanı. */}
          <div className="rounded-[20px] border bg-card p-6">
            <h3 className="text-base font-semibold">Her lisansta hepsi var</h3>
            <p className="mt-1 text-sm text-muted-foreground">Özellik kısıtlaması yok. Yalnız öğrenci sayısı ve süre değişir.</p>
            <ul className="mt-5 space-y-2.5">
              {PLAN_INCLUDED.slice(0, 5).map(item => (
                <Included key={item}>{item}</Included>
              ))}
            </ul>
            {PLAN_INCLUDED.length > 5 && (
              <details className="mt-2.5">
                <summary className="touch-target inline-flex min-h-11 cursor-pointer items-center text-sm font-medium underline underline-offset-4">
                  Kalan {PLAN_INCLUDED.length - 5} özellik
                </summary>
                <ul className="mt-1 space-y-2.5">
                  {PLAN_INCLUDED.slice(5).map(item => (
                    <Included key={item}>{item}</Included>
                  ))}
                </ul>
              </details>
            )}
          </div>
        </div>

        <GuaranteeStrip className="mt-8" />

        {/* DENEME SINIRI AÇIKÇA YAZILI. Hiç söylenmiyordu; öğretmen
            dördüncü öğrenciyi eklerken sınıra ilk kez orada takılıyordu. */}
        <p className="mt-4 text-center text-sm text-muted-foreground">
          {TRIAL_DAYS} günlük denemede en fazla {TRIAL_STUDENT_LIMIT} öğrenci
          ekleyebilirsiniz. Öğrenci ve veli hesapları ücretsizdir — yalnızca
          öğretmen tarafı ücretlendirilir.{' '}
          <Link href="/iade" className="underline underline-offset-4 hover:text-foreground">
            İade koşulları
          </Link>
        </p>
      </div>
    </section>
  )
}

function Included({ children }: { children: string }) {
  return (
    <li className="flex gap-2.5 text-sm">
      <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-success-foreground" />
      <span className="text-muted-foreground">{children}</span>
    </li>
  )
}
