import { formatPercent } from '@/lib/format'
import { cn } from '@/lib/utils'

interface ProgressBarProps {
  /** 0–100. Aralık dışı değerler kırpılır. */
  value: number
  /** Onay bekleyen pay (0–100): dolgunun yanında açık tonda çizilir (§2.0). */
  submitted?: number
  className?: string
  /** Ekran okuyucuda çubuğun adı; adsız çubuk yalnız sayı okur. */
  label: string
  /** Dolgu rengi. Varsayılan 'primary' — mevcut kullanımlar değişmez. */
  /** R? / Faz 4: kota göstergesi uyarı ve sınır tonlarını da kullanıyor. */
  tone?: 'primary' | 'success' | 'warning' | 'destructive'
}

const FILL = {
  primary: 'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
  destructive: 'bg-destructive',
}

export function ProgressBar({ value, submitted = 0, className, label, tone = 'primary' }: ProgressBarProps) {
  const pct = Math.max(0, Math.min(100, Math.round(value || 0)))
  const waiting = Math.max(0, Math.min(100 - pct, Math.round(submitted || 0)))

  return (
    <div
      className={cn('flex h-1.5 w-full overflow-hidden rounded-full bg-muted', className)}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuetext={
        waiting > 0 ? `${formatPercent(pct)} tamamlandı, ${formatPercent(waiting)} onay bekliyor` : undefined
      }
      aria-label={label}
    >
      <div
        className={cn('h-full transition-all', waiting === 0 && 'rounded-full', FILL[tone])}
        style={{ width: `${pct}%` }}
      />
      {waiting > 0 && (
        <div className={cn('h-full opacity-45 transition-all', FILL[tone])} style={{ width: `${waiting}%` }} />
      )}
    </div>
  )
}
