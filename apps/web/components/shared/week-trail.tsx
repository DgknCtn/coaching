import {
  trailCurve,
  trailHead,
  trailNodes,
  trailPoints,
  trailSentence,
  trailSolidSegments,
  type TrailDay,
  type TrailNode,
  type TrailPoint,
} from '@iz/shared/week-trail'
import { cn } from '@/lib/utils'

const COLUMN = 50
const HEIGHT = 92
const INSET = 20

/**
 * HAFTANIN İZİ (web-ux-plan §8): öğrencide, öğretmende ve velide aynı çizim.
 * Hesap ve cümle ortak pakette; mobildeki WeekTrail aynı yeri kullanır.
 * `sm`: tablo satırı için yedi nokta, gün adı yok.
 */
export function WeekTrail({ days, today, size = 'lg', className }: { days: TrailDay[]; today: string; size?: 'sm' | 'lg'; className?: string }) {
  const nodes = trailNodes(days, today)
  if (nodes.length === 0) return null
  const label = trailSentence(days, today)

  if (size === 'sm') {
    const width = nodes.length * 20 - 6
    return (
      <div role="img" aria-label={label} className={cn('inline-block align-middle', className)}>
        <svg aria-hidden="true" width={width} height={14} viewBox={`0 0 ${width} 14`} className="block">
          {nodes.map((n, i) => (
            <SmallNode key={n.date} node={n} x={i * 20 + 7} />
          ))}
        </svg>
      </div>
    )
  }

  const width = nodes.length * COLUMN
  const points = trailPoints(nodes.length, { width, height: HEIGHT, inset: INSET })
  const solid = trailSolidSegments(nodes)
  const head = trailHead(nodes)
  const segments = points.slice(0, -1).map((p, i) => trailCurve(p, points[i + 1]))

  return (
    <div role="img" aria-label={label} className={cn('w-full max-w-lg', className)}>
      <svg aria-hidden="true" viewBox={`0 0 ${width} ${HEIGHT}`} className="block w-full overflow-visible" fill="none" strokeWidth={5} strokeLinecap="round">
        {segments.map((d, i) => (
          <path key={d} d={d} className="stroke-trail-rest" strokeDasharray="1 11" visibility={solid.includes(i) ? 'hidden' : undefined} />
        ))}
        {solid.map(i => (
          <path key={i} data-trail="solid" d={segments[i]} className="stroke-trail" />
        ))}
        {/* Bugün bitince iz yarına doğru uzar; parça boyu 1 sayılır. */}
        {head && segments[head.from] && (
          <path
            d={segments[head.from]}
            pathLength={1}
            strokeDasharray="1 1"
            style={{ strokeDashoffset: 1 - head.reach, opacity: head.reach > 0 ? 1 : 0 }}
            className="stroke-trail transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none"
          />
        )}
        {nodes.map((n, i) => (
          <Node key={n.date} node={n} at={points[i]} />
        ))}
      </svg>
      <div aria-hidden="true" className="grid text-center text-xs text-muted-foreground" style={{ gridTemplateColumns: `repeat(${nodes.length}, minmax(0, 1fr))` }}>
        {nodes.map(n => (
          <span key={n.date} className={cn(n.isToday && 'font-bold text-foreground')}>
            {n.short}
          </span>
        ))}
      </div>
    </div>
  )
}

function Node({ node, at: { x, y } }: { node: TrailNode; at: TrailPoint }) {
  const { state, isToday, total } = node
  if (state === 'done') {
    const r = isToday ? 17 : 13
    return (
      <g data-day={state}>
        <circle cx={x} cy={y} r={r} className="fill-trail" />
        <path d={`m${x - 5} ${y} 3.5 4 6.5 -7.5`} className="stroke-trail-check" strokeWidth={2.6} strokeLinejoin="round" />
      </g>
    )
  }
  if (state === 'today') {
    return (
      <g data-day={state}>
        <circle cx={x} cy={y} r={17} className="fill-card stroke-trail" strokeWidth={4} />
        <circle cx={x} cy={y} r={6} className="fill-trail" />
      </g>
    )
  }
  if (state === 'partial') return <circle data-day={state} cx={x} cy={y} r={10} className="fill-card stroke-trail" strokeWidth={4} />
  // İş verilmeyen gün küçük nokta: iz üstünden geçer. Boş geçen ve gelecek gün halka.
  if (total === 0) return <circle data-day={state} cx={x} cy={y} r={5} className={state === 'rest' ? 'fill-trail' : 'fill-trail-rest'} />
  return <circle data-day={state} cx={x} cy={y} r={9} className="fill-card stroke-trail-rest" strokeWidth={3} />
}

function SmallNode({ node: { state, total }, x }: { node: TrailNode; x: number }) {
  const common = { 'data-day': state, cx: x, cy: 7 }
  if (state === 'done') return <circle {...common} r={6.5} className="fill-trail" />
  if (state === 'today') return <circle {...common} r={5} className="fill-card stroke-trail" strokeWidth={3} />
  if (state === 'partial') return <circle {...common} r={4} className="fill-trail" />
  if (total === 0) return <circle {...common} r={2.5} className={state === 'rest' ? 'fill-trail' : 'fill-trail-rest'} />
  if (state === 'missed') return <circle {...common} r={5} className="fill-none stroke-trail-rest" strokeWidth={3} />
  return <circle {...common} r={6.5} className="fill-trail-rest" />
}
