'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Check, Lock, Phone, RotateCcw } from 'lucide-react'
import { packageForStudents, packagePriceKurus, type LicensePackage, type PackageMonths } from '@iz/shared/license-packages'
import { Button } from '@/components/ui/button'
import { applyPartnerDiscount, formatKurus, type PartnerDiscount } from '@/lib/billing/pricing'
import { formatPercent } from '@/lib/format'
import { BRAND, contactMailto } from '@/lib/brand'
import { PLAN_INCLUDED } from '@/lib/plans'
import type { PackageChoice } from '@/lib/billing/package-choice'
import { PackageOptions } from './package-options'

// PAKET SATIN ALMA (204). Gösterilen tutar bilgi içindir: istek yalnız
// (paket, süre) gönderir, ödenecek tutarı create_billing_order belirler.

export function PackagePicker({
  packages,
  onPurchase,
  activeStudents = 0,
  partnerDiscount = null,
  initial = null,
}: {
  packages: LicensePackage[]
  onPurchase: (studentLimit: number, months: number) => Promise<{ error?: string; paymentPageUrl?: string }>
  activeStudents?: number
  partnerDiscount?: PartnerDiscount | null
  /** Vitrinde seçilen paket; öğrenciler sığmıyorsa yok sayılır. */
  initial?: PackageChoice | null
}) {
  const fitting = packageForStudents(packages, activeStudents)
  const largest = packages[packages.length - 1].studentLimit
  const [months, setMonths] = useState<PackageMonths>(initial?.months ?? 1)
  const [limit, setLimit] = useState(
    initial && initial.studentLimit >= activeStudents ? initial.studentLimit : (fitting?.studentLimit ?? 0)
  )
  const [pending, startTransition] = useTransition()

  const contact = (
    <a
      href={contactMailto(`${BRAND.name}: ${largest} üzeri öğrenci için fiyat`)}
      className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium underline underline-offset-4"
    >
      <Phone aria-hidden className="size-3.5" />
      Bize yazın
    </a>
  )

  if (!fitting) {
    return (
      <div className="rounded-lg border bg-card p-6">
        <p className="text-sm font-medium">{activeStudents} aktif öğrenciniz var</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {largest} öğrencinin üzeri için fiyatı birlikte belirliyoruz.
        </p>
        {contact}
      </div>
    )
  }

  const pkg = packages.find(p => p.studentLimit === limit) ?? fitting
  const price = packagePriceKurus(pkg, months)
  const { discountKurus, grossKurus } = applyPartnerDiscount(price, partnerDiscount?.rate ?? 0)

  function buy() {
    startTransition(async () => {
      const res = await onPurchase(pkg.studentLimit, months)
      if (res.error) toast.error(res.error)
      else if (res.paymentPageUrl) window.location.href = res.paymentPageUrl
    })
  }

  return (
    <div className="rounded-lg border bg-card p-6">
      <PackageOptions
        name="satin-al"
        packages={packages}
        months={months}
        onMonths={setMonths}
        selected={pkg.studentLimit}
        onSelect={setLimit}
        activeStudents={activeStudents}
      />

      <p className="mt-3 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
        {largest} öğrenciden fazlası mı var? {contact}
      </p>

      <div className="mt-4 border-t pt-5" aria-live="polite">
        <p className="text-3xl font-semibold tracking-tight tabular-nums">{formatKurus(grossKurus)}</p>
        <p className="mt-1 text-sm font-medium">
          {pkg.studentLimit} öğrenciye kadar, {months === 12 ? '12 ay' : '1 ay'}
        </p>
        <p className="mt-0.5 text-sm text-muted-foreground">KDV dahil, tek çekim</p>
        {partnerDiscount && discountKurus > 0 && (
          <p className="mt-2 text-sm font-medium text-success-foreground">
            Partner indirimi ({partnerDiscount.code}, {formatPercent(Math.round(partnerDiscount.rate * 100))}, ilk ödeme): −
            {formatKurus(discountKurus)}
          </p>
        )}
      </div>

      <details className="mt-4 rounded-lg border bg-muted/30 px-4">
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">Bütün paketlerde neler var?</summary>
        <ul className="space-y-1.5 pb-4 text-sm text-muted-foreground">
          {PLAN_INCLUDED.map(item => (
            <li key={item} className="flex items-start gap-2">
              <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-success-foreground" />
              {item}
            </li>
          ))}
        </ul>
      </details>

      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <Lock aria-hidden className="size-3.5 shrink-0 text-success-foreground" />
          Tek seferlik ödeme
        </span>
        <span className="flex items-center gap-1.5">
          <RotateCcw aria-hidden className="size-3.5 shrink-0 text-success-foreground" />
          Süre bitince kendiliğinden yenilenmez
        </span>
      </div>

      <Button type="button" size="lg" className="mt-4 w-full" disabled={pending} onClick={buy}>
        {pending ? 'Ödeme sayfası açılıyor…' : 'Güvenli Ödemeye Geç'}
      </Button>

      <p className="mt-3 text-center text-xs text-muted-foreground">
        Süre bitmeden size hatırlatırız. Devam ederek{' '}
        <Link href="/mesafeli-satis" className="underline underline-offset-2">
          mesafeli satış sözleşmesini
        </Link>{' '}
        ve{' '}
        <Link href="/on-bilgilendirme" className="underline underline-offset-2">
          ön bilgilendirme formunu
        </Link>{' '}
        kabul edersiniz.
      </p>
    </div>
  )
}
