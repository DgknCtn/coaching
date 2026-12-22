import { StyleSheet, View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { formatPercent } from '@iz/shared/format'
import { radius, useTheme, type Palette } from '@/theme/tokens'
import { Text } from './text'

const clamp = (v: number) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0))

/** Yatay ilerleme çubuğu (0–1). `submitted`: onay bekleyen pay, açık tonda (web-ux-plan §2.0). */
export function ProgressBar({
  value,
  submitted = 0,
  label,
  color = 'primary',
}: {
  value: number
  submitted?: number
  label: string
  color?: keyof Palette
}) {
  const { c } = useTheme()
  const v = clamp(value)
  const waiting = Math.min(1 - v, clamp(submitted))
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{
        min: 0,
        max: 100,
        now: Math.round(v * 100),
        ...(waiting > 0 && { text: `${formatPercent(v * 100)} tamamlandı, ${formatPercent(waiting * 100)} onay bekliyor` }),
      }}
      style={[styles.track, { backgroundColor: c.muted }]}
    >
      <View style={[styles.fill, { width: `${v * 100}%`, backgroundColor: c[color] }]} />
      {waiting > 0 ? <View style={[styles.waiting, { width: `${waiting * 100}%`, backgroundColor: c[color] }]} /> : null}
    </View>
  )
}

/** İlerleme halkası; ortada yüzde ya da verilen metin. */
export function ProgressRing({ value, size = 56, stroke = 6, label, center }: { value: number; size?: number; stroke?: number; label: string; center?: string }) {
  const { c } = useTheme()
  const v = clamp(value)
  const r = (size - stroke) / 2
  const len = 2 * Math.PI * r
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}
      style={{ width: size, height: size }}
    >
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.muted} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={v >= 1 ? c.success : c.primary}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${len} ${len}`}
          strokeDashoffset={len * (1 - v)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={styles.center}>
          <Text variant="caption" style={{ fontWeight: '700', fontVariant: ['tabular-nums'], fontSize: Math.min(12, size * 0.26) }} maxFontSizeMultiplier={1.2}>
            {center ?? `%${Math.round(v * 100)}`}
          </Text>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  track: { height: 8, borderRadius: radius.full, overflow: 'hidden', flexDirection: 'row' },
  fill: { height: '100%', borderRadius: radius.full },
  waiting: { height: '100%', opacity: 0.45 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
})
