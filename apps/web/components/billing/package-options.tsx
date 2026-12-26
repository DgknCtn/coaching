'use client'

import { packagePriceKurus, yearlySavingPercent, type LicensePackage, type PackageMonths } from '@iz/shared/license-packages'
import { formatKurus } from '@/lib/billing/pricing'
import { formatPercent } from '@/lib/format'
import { cn } from '@/lib/utils'

// PAKET SEÇENEKLERİ: vitrin ve ödeme ekranı AYNI bileşeni kullanır; iki
// yerde başka fiyat gösterilemez. Gerçek radyo düğmeleri: ok tuşları ve
// "seçili" duyurusu tarayıcıdan gelir.

const PERIODS: { months: PackageMonths; label: string }[] = [
  { months: 1, label: 'Aylık' },
  { months: 12, label: 'Yıllık' },
]

const focusRing = 'has-[:focus-visible]:border-ring has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50'

export function PackageOptions({
  name,
  packages,
  months,
  onMonths,
  selected,
  onSelect,
  activeStudents = 0,
}: {
  /** Aynı sayfada iki kez kullanılırsa radyo grupları karışmasın. */
  name: string
  packages: LicensePackage[]
  months: PackageMonths
  onMonths: (m: PackageMonths) => void
  selected: number
  onSelect: (studentLimit: number) => void
  activeStudents?: number
}) {
  const saving = Math.min(...packages.map(yearlySavingPercent))
  return (
    <div className="@container space-y-4">
      <fieldset>
        <legend className="sr-only">Ödeme dönemi</legend>
        <div className="grid grid-cols-2 gap-1 rounded-lg border bg-muted/40 p-1 @lg:inline-grid">
          {PERIODS.map(p => (
            <label
              key={p.months}
              className={cn(
                'flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-transparent px-4 text-sm',
                focusRing,
                months === p.months ? 'border-border bg-card font-semibold' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <input
                type="radio"
                name={`${name}-donem`}
                value={p.months}
                checked={months === p.months}
                onChange={() => onMonths(p.months)}
                className="sr-only"
              />
              {p.label}
              {p.months === 12 && saving > 0 && (
                <span className="whitespace-nowrap rounded-sm bg-success-subtle px-1.5 py-0.5 text-xs font-medium text-success-foreground">
                  {formatPercent(saving)}<span className="max-sm:sr-only"> indirim</span>
                </span>
              )}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="sr-only">Paket</legend>
        <div className="grid grid-cols-1 gap-3 @lg:grid-cols-3">
          {packages.map(p => {
            const tooSmall = activeStudents > p.studentLimit
            const active = selected === p.studentLimit && !tooSmall
            const price = packagePriceKurus(p, months)
            return (
              <label
                key={p.studentLimit}
                className={cn(
                  'flex flex-col rounded-lg border p-4 transition-colors',
                  focusRing,
                  tooSmall
                    ? 'cursor-not-allowed bg-muted/40 text-muted-foreground'
                    : active
                      ? 'cursor-pointer border-primary bg-primary/10'
                      : 'cursor-pointer hover:border-primary/40 hover:bg-muted/50'
                )}
              >
                <input
                  type="radio"
                  name={`${name}-paket`}
                  value={p.studentLimit}
                  checked={active}
                  disabled={tooSmall}
                  onChange={() => onSelect(p.studentLimit)}
                  className="sr-only"
                />
                <span className="text-sm font-medium">{p.studentLimit} öğrenciye kadar</span>
                <span className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{formatKurus(price)}</span>
                <span className="text-sm text-muted-foreground">{months === 12 ? 'yıllık' : 'aylık'}, KDV dahil</span>
                <span className="mt-2 text-xs text-muted-foreground">
                  {tooSmall
                    ? `${activeStudents} aktif öğrenciniz var, bu pakete sığmıyor`
                    : months === 12
                      ? `Ayda ${formatKurus(Math.round(price / 12))}`
                      : `Öğrenci başına ${formatKurus(Math.round(price / p.studentLimit))}`}
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>
    </div>
  )
}
