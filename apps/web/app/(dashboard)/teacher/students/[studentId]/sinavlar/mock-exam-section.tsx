import { Target } from 'lucide-react'
import type { MockExam } from '@iz/shared/loaders/mock-exams'
import { trendFor } from '@iz/shared/loaders/mock-exams'
import { MOCK_EXAM_TYPES } from '@iz/shared/mock-exams'
import { Badge } from '@/components/ui/badge'
import { formatDateTr } from '@/lib/format'
import { MockTrendChart } from './mock-trend-chart'
import { DeleteMockExamButton } from './delete-mock-exam-button'

// DENEME KARNESİ (181, S4-1): ders bazında D/Y/B ve net, toplam net,
// hedef ve son 6 denemenin trendi. Sayılar yan yana; yorum üretilmez.

const fmt = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })

export function MockExamSection({ exams, studentId }: { exams: MockExam[]; studentId: string }) {
  if (exams.length === 0) {
    return <p className="text-sm text-muted-foreground">Henüz deneme yok. TYT, AYT ya da LGS denemesinin ders sonuçlarını girin; net ve trend kendiliğinden hesaplanır.</p>
  }
  const types = MOCK_EXAM_TYPES.filter(t => exams.some(e => e.examType === t))
  return (
    <div className="space-y-6">
      {types.map(type => (
        <div key={type} className="space-y-2 rounded-lg border bg-card p-4">
          <p className="text-sm font-medium">{type} · toplam net trendi</p>
          <MockTrendChart exams={trendFor(exams, type)} />
        </div>
      ))}
      <div className="space-y-4">
        {exams.map((e, i) => {
          const prev = exams.slice(i + 1).find(p => p.examType === e.examType)
          const delta = prev ? Math.round((e.totalNet - prev.totalNet) * 100) / 100 : null
          return (
            <article key={e.id} className="rounded-lg border bg-card">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{e.name}</p>
                  <p className="text-xs text-muted-foreground">{formatDateTr(e.examDate)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="neutral">{e.examType}</Badge>
                  <span className="text-lg font-semibold tabular-nums">{fmt(e.totalNet)} net</span>
                  {delta !== null && delta !== 0 && (
                    <span className={delta > 0 ? 'text-xs text-success-foreground tabular-nums' : 'text-xs text-destructive tabular-nums'}>
                      {delta > 0 ? '+' : ''}
                      {fmt(delta)}
                    </span>
                  )}
                  <DeleteMockExamButton studentId={studentId} examId={e.id} name={e.name} />
                </div>
              </header>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                      <th className="px-4 py-2 font-medium">Ders</th>
                      <th className="px-2 py-2 text-right font-medium">D</th>
                      <th className="px-2 py-2 text-right font-medium">Y</th>
                      <th className="px-2 py-2 text-right font-medium">B</th>
                      <th className="px-4 py-2 text-right font-medium">Net</th>
                    </tr>
                  </thead>
                  <tbody>
                    {e.subjects.map(s => (
                      <tr key={s.subject} className="border-t">
                        <td className="px-4 py-1.5">{s.label}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{s.correct}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{s.wrong}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{s.blank}</td>
                        <td className="px-4 py-1.5 text-right font-medium tabular-nums">{fmt(s.net)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {e.targetNet !== null && (
                <p className="flex items-center gap-1.5 border-t px-4 py-2 text-xs text-muted-foreground">
                  <Target className="size-3.5" />
                  Hedef {fmt(e.targetNet)} net ·{' '}
                  {e.totalNet >= e.targetNet ? 'hedefe ulaşıldı' : `hedefe ${fmt(Math.round((e.targetNet - e.totalNet) * 100) / 100)} net var`}
                </p>
              )}
            </article>
          )
        })}
      </div>
    </div>
  )
}
