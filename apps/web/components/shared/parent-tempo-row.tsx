import { calculatePlanTempo, parentTempoSentence } from '@/lib/plan-pace'
import type { UnitMode } from '@/lib/unit-labels'
import { ProgressBar } from '@/components/shared/progress-bar'
import { cn } from '@/lib/utils'
import { formatPercent } from '@/lib/format'

// Velinin gördüğü plan/tempo satırı.
//
// NEDEN AYRI BİR BİLEŞEN: veli bugüne kadar öğretmenle BİREBİR aynı
// PlanTempoCard'ı görüyordu — başlangıç tempsu, gerekli tempo, kalan hafta,
// hedef tarih, yüzde. R6 bekleme listesinde "veli panelindeki tempo
// göstergelerinin sadeleştirilmesi" maddesi tam olarak bunu bekliyordu.
//
// Veli bu sayılarla bir KARAR VERMİYOR: ödev atamıyor, hedef değiştirmiyor.
// Onun sorusu tek: "iyi gidiyor mu, gitmiyorsa ne kadar geride?" Bu yüzden
// çıktı tek cümleye iner ve kart yığını yerine kitap başına bir satır olur.
//
// HESAP AYNIDIR: calculatePlanTempo. Veliye farklı bir matematik
// gösterilmiyor, aynı sonucun daha az teknik anlatımı gösteriliyor.

type Tone = 'ok' | 'warn' | 'done'

const TONE_STYLE: Record<Tone, string> = {
  done: 'text-success-foreground',
  ok: 'text-muted-foreground',
  warn: 'text-warning-foreground',
}

export function ParentTempoRow({
  bookTitle,
  startDate,
  targetEndDate,
  totalUnits,
  completedUnits,
  previouslyCompleted,
  trackingMode,
  bare = false,
}: {
  bookTitle: string
  startDate: string | null
  targetEndDate: string | null
  totalUnits: number
  completedUnits: number
  previouslyCompleted?: number
  trackingMode?: UnitMode
  /** Kendi kutusu olmadan: liste satırı içinde. */
  bare?: boolean
}) {
  // Cümle mobil ile ortak (@iz/shared/plan-pace).
  const tempo = calculatePlanTempo({ startDate, targetEndDate, totalUnits, completedUnits, previouslyCompleted, trackingMode })
  const { sentence, tone } = parentTempoSentence({ startDate, targetEndDate, totalUnits, completedUnits, previouslyCompleted, trackingMode })

  return (
    <div className={bare ? undefined : 'rounded-lg border bg-card p-3'}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="truncate text-sm font-medium">{bookTitle}</p>
        <p className="shrink-0 text-xs tabular-nums text-muted-foreground">
          {completedUnits}/{totalUnits} · {formatPercent(tempo.completionPercentage)}
        </p>
      </div>

      <ProgressBar
        className="mt-2"
        value={tempo.completionPercentage}
        label={`${bookTitle} ilerlemesi`}
      />

      {/* Renk tek başına anlam taşımaz: cümlenin kendisi durumu söylüyor. */}
      <p className={cn('mt-1.5 text-xs', TONE_STYLE[tone])}>{sentence}</p>
    </div>
  )
}
