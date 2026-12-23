import type { FocusReport } from '@iz/shared/focus'
import { formatFocusMinutes } from '@iz/shared/focus'

// KOÇUN GÖRDÜĞÜ ÇALIŞMA SÜRESİ: hangi gün ne kadar, hangi işe. Öğrencinin
// beyanıdır; bunu her zaman yazar.

const day = (date: string, opts: Intl.DateTimeFormatOptions) => new Date(`${date}T12:00:00Z`).toLocaleDateString('tr-TR', { ...opts, timeZone: 'UTC' })

export function StudyTimeCard({ report }: { report: FocusReport }) {
  if (report.sessions === 0) {
    return (
      <p className="px-4 py-3 text-sm text-muted-foreground">
        Son {report.days.length} günde süre kaydı yok. Öğrenci, ödevinin yanındaki &quot;Süre tut&quot; düğmesiyle kaydeder.
      </p>
    )
  }
  const max = Math.max(...report.days.map(d => d.minutes))
  return (
    <div className="grid grid-cols-1 gap-x-8 gap-y-4 p-4 sm:grid-cols-2">
      <div>
        <p className="text-sm text-muted-foreground">
          <span className="text-lg font-semibold text-foreground tabular-nums">{formatFocusMinutes(report.minutes)}</span> · {report.activeDays} gün, {report.sessions} oturum
        </p>
        <ul className="mt-3 flex h-28 items-end gap-2">
          {report.days.map(d => (
            <li key={d.date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${day(d.date, { day: 'numeric', month: 'long', weekday: 'long' })}: ${formatFocusMinutes(d.minutes)}`}>
              <span className="text-xs leading-none tabular-nums text-muted-foreground">{d.minutes > 0 ? d.minutes : ''}</span>
              <span aria-hidden className={d.minutes > 0 ? 'w-full max-w-8 rounded-t bg-primary' : 'w-full max-w-8 bg-border'} style={{ height: d.minutes > 0 ? `${Math.max(4, Math.round((d.minutes / max) * 72))}px` : '2px' }} />
              <span className="text-xs text-muted-foreground">
                <span aria-hidden>{day(d.date, { weekday: 'short' })}</span>
                <span className="sr-only">{`${day(d.date, { weekday: 'long' })}: ${formatFocusMinutes(d.minutes)}`}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <ul className="divide-y text-sm">
          {report.works.slice(0, 5).map(w => (
            <li key={w.title} className="flex justify-between gap-4 py-2 first:pt-0">
              <span className="min-w-0 truncate">{w.title}</span>
              <span className="shrink-0 tabular-nums text-muted-foreground">{formatFocusMinutes(w.minutes)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">Süreler dakika; öğrencinin kendi kaydıdır.</p>
      </div>
    </div>
  )
}
