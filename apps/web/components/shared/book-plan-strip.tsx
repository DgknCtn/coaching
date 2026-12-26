import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { ProgressBar } from '@/components/shared/progress-bar'
import { bookPlanSummary } from '@/lib/book-plan-summary'
import { formatPercent } from '@/lib/format'
import type { PlanTempoInput } from '@/lib/plan-pace'
import { unitLabel } from '@/lib/unit-labels'
import { cn } from '@/lib/utils'

function Fact({ label, value, hint }: { label: string; value: string; hint?: string | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-semibold tabular-nums">
        {value}
        {hint && <span className="block text-xs font-normal text-muted-foreground">{hint}</span>}
      </dd>
    </div>
  )
}

/**
 * KİTABIN PLANI, TEK ŞERİT: yüzde, durum, bitiş ve gereken tempo aynı satırda.
 * Çubuktaki çizgi bugün olunması gereken yerdir.
 */
export function BookPlanStrip({
  title,
  className,
  children,
  ...input
}: PlanTempoInput & { title: string; className?: string; children?: ReactNode }) {
  const plan = bookPlanSummary(input)
  return (
    <section aria-label={`${title}: plan ve tempo`} className={cn('rounded-xl border bg-card px-4 py-3', className)}>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        <div className="min-w-56 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-2xl font-semibold tabular-nums">{formatPercent(plan.percentage)}</span>
            <Badge variant={plan.status.tone}>{plan.status.text}</Badge>
            <span className="text-xs tabular-nums text-muted-foreground">
              {input.completedUnits} / {input.totalUnits} {unitLabel(input.trackingMode)}
              {plan.expectedPercentage !== null && ` · plana göre bugün ${formatPercent(plan.expectedPercentage)}`}
            </span>
          </div>
          <div className="relative mt-2">
            <ProgressBar value={plan.percentage} label={`${title} ilerlemesi`} className="h-2" />
            {plan.expectedPercentage !== null && (
              <span
                className="absolute -top-1 h-4 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
                style={{ left: `${plan.expectedPercentage}%` }}
                aria-hidden
              />
            )}
          </div>
        </div>
        <dl className="flex flex-wrap gap-x-8 gap-y-2">
          <Fact label="Bitiş" value={plan.end ?? 'Belirlenmedi'} hint={plan.weeksLeft} />
          {plan.pace && (
            <Fact label="Gereken tempo" value={plan.pace} hint={plan.initialPace && `Başta ${plan.initialPace}`} />
          )}
        </dl>
      </div>
      {children}
    </section>
  )
}

/** Listede kitap adının altındaki tek satır; yüzde satırın sağında yazar. */
export function BookPlanLine(input: PlanTempoInput) {
  const plan = bookPlanSummary(input)
  const parts = [plan.end && `Bitiş ${plan.end}`, plan.pace, plan.status.text].filter(Boolean)
  return (
    <p className={cn('mt-0.5 text-xs tabular-nums', plan.status.tone === 'warning' ? 'text-warning-foreground' : plan.status.tone === 'destructive' ? 'text-destructive' : 'text-muted-foreground')}>
      {parts.join(' · ')}
    </p>
  )
}
