import { useEffect } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated'
import Svg, { Circle, Path } from 'react-native-svg'
import {
  trailCurve,
  trailCurveLength,
  trailDayLabel,
  trailHead,
  trailNodes,
  trailPoints,
  trailSentence,
  trailSolidSegments,
  type TrailDay,
  type TrailNode,
  type TrailPoint,
} from '@iz/shared/week-trail'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { useReducedMotion } from './motion'
import { Text } from './text'

const COLUMN = 50
const HEIGHT = 92
const INSET = 20
const STROKE = 5
const GROW_MS = 500

const AnimatedPath = Animated.createAnimatedComponent(Path)

interface Paint {
  /** Dolu iz ve bitmiş gün. */
  line: string
  /** Gelecek ve boş geçen gün. */
  rest: string
  check: string
  /** Halkaların içi: izin üstünde durduğu yüzey. */
  hole: string
}

/**
 * HAFTANIN İZİ: web'deki components/shared/week-trail.tsx ile aynı çizim;
 * hesap ve cümle ortak pakette. `onSelect` verilirse her gün bir düğmedir.
 * `tone="onBrand"`: dolu marka zemininde (kutlama) beyaz iz.
 */
export function WeekTrail({
  days,
  today,
  size = 'lg',
  tone = 'default',
  selected,
  onSelect,
}: {
  days: TrailDay[]
  today: string
  size?: 'sm' | 'lg'
  tone?: 'default' | 'onBrand'
  selected?: string
  onSelect?: (date: string) => void
}) {
  const { c } = useTheme()
  const nodes = trailNodes(days, today)
  if (nodes.length === 0) return null

  const onBrand = tone === 'onBrand'
  const paint: Paint = onBrand
    ? { line: c.celebrateForeground, rest: `${c.celebrateForeground}66`, check: c.celebrate, hole: c.celebrate }
    : { line: c.trail, rest: c.trailRest, check: c.trailCheck, hole: c.card }
  const image = { accessible: true, accessibilityRole: 'image', accessibilityLabel: trailSentence(days, today) } as const

  if (size === 'sm') {
    const width = nodes.length * 20 - 6
    return (
      <View {...image} style={styles.small}>
        <Svg width={width} height={14}>
          {nodes.map((n, i) => (
            <SmallNode key={n.date} node={n} x={i * 20 + 7} paint={paint} />
          ))}
        </Svg>
      </View>
    )
  }

  const width = nodes.length * COLUMN
  const points = trailPoints(nodes.length, { width, height: HEIGHT, inset: INSET })
  const solid = trailSolidSegments(nodes)
  const head = trailHead(nodes)
  const headEnd = head ? points[head.from + 1] : undefined

  return (
    <View style={styles.wrap} {...(onSelect ? null : image)}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg viewBox={`0 0 ${width} ${HEIGHT}`} style={{ width: '100%', aspectRatio: width / HEIGHT }} fill="none" strokeWidth={STROKE} strokeLinecap="round">
          {points.slice(0, -1).map((p, i) => (
            <Path
              key={i}
              d={trailCurve(p, points[i + 1])}
              stroke={solid.includes(i) ? paint.line : paint.rest}
              strokeDasharray={solid.includes(i) ? undefined : '1 11'}
            />
          ))}
          {head && headEnd ? <TrailHead from={points[head.from]} to={headEnd} reach={head.reach} color={paint.line} /> : null}
          {nodes.map((n, i) => (
            <Node key={n.date} node={n} at={points[i]} paint={paint} />
          ))}
        </Svg>
        <View style={styles.row}>
          {nodes.map(n => {
            const on = n.date === selected
            const color = onBrand ? c.celebrateForeground : on ? c.brandSurfaceForeground : n.isToday ? c.foreground : c.mutedForeground
            return (
              <View key={n.date} style={[styles.name, on && { backgroundColor: c.brandSurface }]}>
                {/* Sütun çizimle aynı genişlikte: çok büyük yazıda gün adı komşusuna taşmasın. */}
                <Text variant="caption" numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ color, fontWeight: on || n.isToday ? '700' : '400' }}>
                  {n.short}
                </Text>
              </View>
            )
          })}
        </View>
      </View>
      {onSelect ? (
        <View style={[StyleSheet.absoluteFill, styles.row]}>
          {nodes.map(n => (
            <Pressable
              key={n.date}
              accessibilityRole="button"
              accessibilityState={{ selected: n.date === selected }}
              accessibilityLabel={n.isToday ? `Bugün, ${n.name}${trailDayLabel(n).slice(n.name.length)}` : trailDayLabel(n)}
              onPress={() => onSelect(n.date)}
              style={styles.day}
            />
          ))}
        </View>
      ) : null}
    </View>
  )
}

/** Bugün bitince iz yarına doğru uzar. */
function TrailHead({ from, to, reach, color }: { from: TrailPoint; to: TrailPoint; reach: number; color: string }) {
  const reduced = useReducedMotion()
  const length = trailCurveLength(from, to)
  const shown = useSharedValue(0)
  useEffect(() => {
    shown.set(reduced ? reach : withTiming(reach, { duration: GROW_MS, easing: Easing.bezier(0.23, 1, 0.32, 1) }))
  }, [reach, reduced, shown])
  // Yuvarlak uç sıfır boyda bile nokta bırakır; iz uzamadıysa çizilmez.
  const animated = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - shown.get()), strokeOpacity: shown.get() > 0 ? 1 : 0 }))
  return <AnimatedPath d={trailCurve(from, to)} stroke={color} strokeDasharray={[length, length]} animatedProps={animated} />
}

function Node({ node: { state, isToday, total }, at: { x, y }, paint }: { node: TrailNode; at: TrailPoint; paint: Paint }) {
  if (state === 'done') {
    return (
      <>
        <Circle cx={x} cy={y} r={isToday ? 17 : 13} fill={paint.line} stroke="none" />
        <Path d={`m${x - 5} ${y} 3.5 4 6.5 -7.5`} stroke={paint.check} strokeWidth={2.6} strokeLinejoin="round" />
      </>
    )
  }
  if (state === 'today') {
    return (
      <>
        <Circle cx={x} cy={y} r={17} fill={paint.hole} stroke={paint.line} strokeWidth={4} />
        <Circle cx={x} cy={y} r={6} fill={paint.line} stroke="none" />
      </>
    )
  }
  if (state === 'partial') return <Circle cx={x} cy={y} r={10} fill={paint.hole} stroke={paint.line} strokeWidth={4} />
  // İş verilmeyen gün küçük nokta: iz üstünden geçer. Boş geçen ve gelecek gün halka.
  if (total === 0) return <Circle cx={x} cy={y} r={5} fill={state === 'rest' ? paint.line : paint.rest} stroke="none" />
  return <Circle cx={x} cy={y} r={9} fill={paint.hole} stroke={paint.rest} strokeWidth={3} />
}

function SmallNode({ node: { state, total }, x, paint }: { node: TrailNode; x: number; paint: Paint }) {
  const at = { cx: x, cy: 7 }
  if (state === 'done') return <Circle {...at} r={6.5} fill={paint.line} />
  if (state === 'today') return <Circle {...at} r={5} fill={paint.hole} stroke={paint.line} strokeWidth={3} />
  if (state === 'partial') return <Circle {...at} r={4} fill={paint.line} />
  if (total === 0) return <Circle {...at} r={2.5} fill={state === 'rest' ? paint.line : paint.rest} />
  if (state === 'missed') return <Circle {...at} r={5} fill="none" stroke={paint.rest} strokeWidth={3} />
  return <Circle {...at} r={6.5} fill={paint.rest} />
}

const styles = StyleSheet.create({
  wrap: { width: '100%', maxWidth: 512, alignSelf: 'center' },
  small: { alignSelf: 'flex-start' },
  row: { flexDirection: 'row' },
  name: { flex: 1, alignItems: 'center', borderRadius: radius.full, paddingVertical: space[1] },
  day: { flex: 1, minHeight: MIN_TOUCH },
})
