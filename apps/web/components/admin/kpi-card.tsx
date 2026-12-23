import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatPercent } from '@/lib/format'
import { Sparkline } from './charts/sparkline'

// KPI KARTI (dataviz: stat tile) — etiket · değer · değişim · eğilim.
//
// Değişim: önceki EŞİT döneme göre, işaretli. Rengi "yön × yukarısı iyi
// mi" belirler; renk tek başına anlam taşımaz (ok + yüzde yazılı).
// Önceki dönem sıfırsa yüzde yazılmaz (lib/admin/chart-scale).

export function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  trend,
  change,
  upIsGood = true,
  href,
  tone = 'default',
}: {
  label: string
  value: string | number
  hint?: string
  icon?: LucideIcon
  trend?: number[]
  /** Önceki döneme göre yüzde; null = karşılaştırılamaz. */
  change?: number | null
  upIsGood?: boolean
  href?: string
  tone?: 'default' | 'warning' | 'destructive'
}) {
  const body = (
    <div
      className={cn(
        'flex h-full flex-col gap-1.5 bg-card p-3 transition-colors sm:p-4',
        href && 'hover:bg-muted/40'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
          {tone !== 'default' && (
            <span aria-hidden className={cn('size-2 shrink-0 rounded-full', tone === 'destructive' ? 'bg-destructive' : 'bg-warning')} />
          )}
          {label}
        </p>
        {Icon && <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
      </div>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{value}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs">
            {change !== undefined && change !== null && (
              <span
                className={cn(
                  'inline-flex items-center gap-0.5 font-medium',
                  change === 0
                    ? 'text-muted-foreground'
                    : (change > 0) === upIsGood
                      ? 'text-success-foreground'
                      : 'text-destructive-foreground'
                )}
              >
                {change > 0 ? (
                  <ArrowUpRight className="size-3" aria-hidden />
                ) : change < 0 ? (
                  <ArrowDownRight className="size-3" aria-hidden />
                ) : null}
                {change > 0 ? '+' : ''}
                {formatPercent(change)}
                <span className="sr-only"> önceki döneme göre</span>
              </span>
            )}
            {hint && <span className="text-muted-foreground">{hint}</span>}
          </div>
        </div>
        {trend && (
          <span className="hidden shrink-0 sm:block">
            <Sparkline values={trend} />
          </span>
        )}
      </div>
    </div>
  )
  return href ? (
    <Link href={href} className="block outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
      {body}
    </Link>
  ) : (
    body
  )
}

const COLUMNS = {
  1: 'grid-cols-1',
  2: '',
  3: 'sm:grid-cols-3 max-sm:*:last:odd:col-span-2',
  4: 'lg:grid-cols-4',
  5: 'sm:grid-cols-3 lg:grid-cols-5 max-sm:*:last:odd:col-span-2',
} as const

/**
 * SAYI ŞERİDİ: yan yana sayılar tek kartın hücreleri. Ayrı ayrı kutular
 * hepsine aynı ağırlığı verip sayfayı uzatıyordu; telefonda ikişerli durur.
 */
export function KpiGroup({ columns = 4, className, children }: { columns?: keyof typeof COLUMNS; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn('overflow-hidden rounded-lg border bg-card', className)}>
      {/* Hücre çizgileri sağda ve altta; -1px dış kenardakileri kartın sınırına gizler. */}
      <div className={cn('-mr-px -mb-px grid grid-cols-2 *:border-r *:border-b', COLUMNS[columns])}>{children}</div>
    </div>
  )
}
