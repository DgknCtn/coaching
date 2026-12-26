import { calculatePlanPace, calculatePlanTempo, type PlanTempoInput } from '@/lib/plan-pace'
import { formatTempo } from '@/lib/unit-labels'

export interface BookPlanSummary {
  percentage: number
  /** Plan çizgisine göre bugün olunması gereken yer; plan yoksa null. */
  expectedPercentage: number | null
  status: { text: string; tone: 'success' | 'warning' | 'destructive' | 'neutral' }
  end: string | null
  weeksLeft: string | null
  /** Bitişe yetişmek için gereken tempo; bittiyse ya da tarih geçtiyse null. */
  pace: string | null
  initialPace: string | null
}

/**
 * Kitabın planı tek bakışta: yüzde, bitiş, gereken tempo ve durum. Kitap
 * sayfası, Ödev Planlama ve Kitaplar listesi AYNI özeti gösterir. Hesap
 * lib/plan-pace.ts'in; burada yalnız söze dökülür.
 */
export function bookPlanSummary(input: PlanTempoInput): BookPlanSummary {
  const tempo = calculatePlanTempo(input)
  const pace = calculatePlanPace(input)
  const hasPlan = input.targetEndDate !== null
  const done = tempo.totalUnits > 0 && tempo.remainingUnits === 0
  const running = hasPlan && !done && !tempo.isTargetReached

  let status: BookPlanSummary['status']
  if (done) status = { text: 'Tamamlandı', tone: 'success' }
  else if (!hasPlan) status = { text: 'Bitiş tarihi yok', tone: 'neutral' }
  else if (tempo.isTargetReached) status = { text: 'Bitiş tarihi geçti', tone: 'destructive' }
  else if (pace.phraseKey === 'not_started') status = { text: 'Plan başlamadı', tone: 'neutral' }
  else status = { text: pace.shortPhrase ?? 'Plan çizgisinde', tone: pace.phraseKey === 'behind' ? 'warning' : 'success' }

  return {
    percentage: tempo.completionPercentage,
    expectedPercentage:
      running && pace.phraseKey !== 'not_started' && tempo.totalUnits > 0
        ? Math.round((pace.expectedCompletedUnits / tempo.totalUnits) * 100)
        : null,
    status,
    end: input.targetEndDate
      ? new Date(input.targetEndDate).toLocaleDateString('tr-TR', { timeZone: 'UTC' })
      : null,
    weeksLeft: running ? `${tempo.remainingWeeks} hafta kaldı` : null,
    pace: running ? formatTempo(tempo.requiredPacePerWeek, input.trackingMode ?? 'test') : null,
    initialPace: running && tempo.initialPacePerWeek !== null ? formatTempo(tempo.initialPacePerWeek, input.trackingMode ?? 'test') : null,
  }
}
