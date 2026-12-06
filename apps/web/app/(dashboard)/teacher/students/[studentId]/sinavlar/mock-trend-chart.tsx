import type { MockExam } from '@iz/shared/loaders/mock-exams'
import { formatDateTr } from '@/lib/format'

// DENEME NET TRENDİ — kütüphanesiz SVG (finans grafiğiyle aynı gerekçe:
// tek bir çizgi için grafik paketi yüklenmez).
//
// Ölçek 0'dan başlar: yalnız min–max arasını gösteren eksen küçük bir
// dalgalanmayı uçurum gibi gösterirdi. Hedef varsa kesikli çizgi.

const W = 560
const H = 160
const PAD = { top: 12, right: 12, bottom: 24, left: 36 }

export function MockTrendChart({ exams }: { exams: MockExam[] }) {
  if (exams.length < 2) {
    return <p className="text-xs text-muted-foreground">Trend için aynı türden en az iki deneme gerekir.</p>
  }
  const target = exams[exams.length - 1].targetNet
  const max = Math.max(1, ...exams.map(e => e.totalNet), target ?? 0) * 1.1
  const x = (i: number) => PAD.left + (i * (W - PAD.left - PAD.right)) / (exams.length - 1)
  const y = (v: number) => PAD.top + (1 - Math.max(0, v) / max) * (H - PAD.top - PAD.bottom)
  const line = exams.map((e, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(e.totalNet).toFixed(1)}`).join(' ')

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full text-primary"
      role="img"
      aria-label={`Son ${exams.length} denemenin toplam neti: ${exams.map(e => e.totalNet).join(', ')}${target !== null ? `; hedef ${target}` : ''}`}
    >
      {[0, 0.5, 1].map(f => (
        <g key={f}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(max * f)} y2={y(max * f)} className="stroke-border" strokeWidth={1} />
          <text x={PAD.left - 6} y={y(max * f) + 4} textAnchor="end" className="fill-muted-foreground text-[10px]">
            {Math.round(max * f)}
          </text>
        </g>
      ))}
      {target !== null && (
        <line x1={PAD.left} x2={W - PAD.right} y1={y(target)} y2={y(target)} className="stroke-success-foreground" strokeWidth={1.5} strokeDasharray="5 4" />
      )}
      <path d={line} fill="none" stroke="currentColor" strokeWidth={2} />
      {exams.map((e, i) => (
        <g key={e.id}>
          <circle cx={x(i)} cy={y(e.totalNet)} r={3.5} fill="currentColor" />
          <text x={x(i)} y={H - 6} textAnchor="middle" className="fill-muted-foreground text-[10px]">
            {formatDateTr(e.examDate).replace(/ \d{4}$/, '')}
          </text>
        </g>
      ))}
    </svg>
  )
}
