import type { MockExam } from '@iz/shared/loaders/mock-exams'
import { formatDateTr } from '@/lib/format'

// VELİYE SON DENEME ÖZETİ (181, S4-1): toplam net, aynı türdeki bir önceki
// denemeye göre değişim, varsa hedef. Ders dökümü öğretmen ekranında;
// veliye yalnız özet (sayı, yorum değil).

const fmt = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })

export function ParentMockSummary({ exams }: { exams: MockExam[] }) {
  const last = exams[0]
  if (!last) return null
  const prev = exams.slice(1).find(e => e.examType === last.examType)
  const delta = prev ? Math.round((last.totalNet - prev.totalNet) * 100) / 100 : null
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-xs text-muted-foreground">
        {last.examType} · {last.name} · {formatDateTr(last.examDate)}
      </p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{fmt(last.totalNet)} net</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {delta === null
          ? 'Karşılaştırılacak önceki deneme yok.'
          : delta === 0
            ? 'Bir önceki denemeyle aynı.'
            : `Bir önceki ${last.examType} denemesine göre ${delta > 0 ? '+' : ''}${fmt(delta)} net.`}
        {last.targetNet !== null && ` Hedef: ${fmt(last.targetNet)} net.`}
      </p>
    </div>
  )
}
