import { View } from 'react-native'
import Svg, { Polyline, Rect } from 'react-native-svg'
import { useTheme, type Palette } from '@/theme/tokens'

// MİNİ GRAFİKLER (Bugün, veli ilerleme). Erişilebilirlik: grafik süs değil,
// `label` ile tüm değerler metin olarak okunur.

export function sparkPoints(values: number[], width: number, height: number, pad = 2): string {
  if (values.length === 0) return ''
  const max = Math.max(...values, 1)
  const min = Math.min(...values, 0)
  const span = max - min || 1
  const step = values.length > 1 ? (width - pad * 2) / (values.length - 1) : 0
  return values
    .map((v, i) => `${(pad + i * step).toFixed(1)},${(height - pad - ((v - min) / span) * (height - pad * 2)).toFixed(1)}`)
    .join(' ')
}

export function Sparkline({ values, width = 120, height = 36, label, color = 'primary' }: { values: number[]; width?: number; height?: number; label: string; color?: keyof Palette }) {
  const { c } = useTheme()
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width, height }}>
      <Svg width={width} height={height}>
        <Polyline points={sparkPoints(values, width, height)} fill="none" stroke={c[color]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      </Svg>
    </View>
  )
}

export function BarChart({ values, width = 240, height = 80, label, highlightLast = true }: { values: number[]; width?: number; height?: number; label: string; highlightLast?: boolean }) {
  const { c } = useTheme()
  const max = Math.max(...values, 1)
  const gap = 4
  const bw = values.length ? (width - gap * (values.length - 1)) / values.length : 0
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width, height }}>
      <Svg width={width} height={height}>
        {values.map((v, i) => {
          const h = Math.max(2, (v / max) * height)
          const last = highlightLast && i === values.length - 1
          return <Rect key={i} x={i * (bw + gap)} y={height - h} width={bw} height={h} rx={3} fill={c.primary} fillOpacity={last ? 1 : 0.28} />
        })}
      </Svg>
    </View>
  )
}
