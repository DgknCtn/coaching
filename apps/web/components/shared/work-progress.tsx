import { ProgressBar } from '@/components/shared/progress-bar'
import { cn } from '@/lib/utils'
import { workSentence, type WorkSummary } from '@iz/shared/work-summary'

/**
 * Üç rolün ortak satırı (docs/web-ux-plan.md §2.0): iki tonlu çubuk ve
 * "24 sayfanın 5'i gönderildi, onay bekliyor. 19 sayfa gecikti."
 */
export function WorkProgress({
  summary,
  label,
  className,
  action,
}: {
  summary: WorkSummary
  label: string
  className?: string
  /** Cümlenin yanındaki küçük düğme (Kopyala). */
  action?: React.ReactNode
}) {
  const sentence = workSentence(summary)
  if (!sentence) return null
  return (
    <div className={cn('space-y-1.5', className)}>
      <ProgressBar
        value={summary.approvedPercent}
        submitted={summary.submittedPercent}
        label={`${label} ilerlemesi`}
      />
      {action ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-sm text-muted-foreground">{sentence}</p>
          {action}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{sentence}</p>
      )}
    </div>
  )
}
