import type { FocusReport } from '@iz/shared/focus'
import { formatFocusMinutes } from '@iz/shared/focus'
import { FocusStart } from './focus-start'

// ÇALIŞMA SÜREM: son 7 günün toplamı ve nereye gittiği. İşe bağlı sayaç
// kartların yanındadır; buradaki, ödevi olmayan çalışma içindir.

export function FocusTimer({ report }: { report: FocusReport }) {
  return (
    <section aria-labelledby="calisma-surem" className="rounded-[20px] border bg-card px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <h2 id="calisma-surem" className="text-sm font-semibold">
            Çalışma sürem
          </h2>
          <p className="text-sm text-muted-foreground">
            {report.sessions === 0 ? 'Son 7 günde kayıt yok. Ödevinin yanındaki "Süre tut" ile başla.' : `Son 7 gün: ${formatFocusMinutes(report.minutes)}, ${report.activeDays} gün`}
          </p>
        </div>
        <FocusStart work={null} label="Serbest çalış" variant="outline" className="h-11 sm:h-9" />
      </div>
      {report.works.length > 0 && (
        <ul className="mt-3 divide-y border-t text-sm">
          {report.works.slice(0, 5).map(w => (
            <li key={w.title} className="flex justify-between gap-4 py-2">
              <span className="min-w-0 truncate">{w.title}</span>
              <span className="shrink-0 tabular-nums text-muted-foreground">{formatFocusMinutes(w.minutes)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
