import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { cubicBezier } from 'react-native-reanimated'
import { space } from '@/theme/tokens'
import { BarChart } from './chart'
import { useReducedMotion } from './motion'
import { Text } from './text'

/** Son haftalarda biten çalışma; çubuklar açılışta tabandan uzar. Son çubuk bu hafta. */
export function WeeksChart({ counts }: { counts: number[] }) {
  const [width, setWidth] = useState(0)
  const reduced = useReducedMotion()
  const title = `Son ${counts.length} haftada biten çalışma`
  return (
    <View style={styles.chart} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
      <Text variant="small" tone="muted">
        {title}
      </Text>
      <Animated.View style={!reduced && width > 0 ? GROW : undefined}>
        <BarChart values={counts} width={width || 240} height={96} label={`${title}: ${counts.join(', ')}`} />
      </Animated.View>
      <Text variant="small" style={styles.bold}>
        Bu hafta {counts.at(-1)} çalışma
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  chart: { gap: space[2] },
  bold: { fontWeight: '600' },
})

const GROW = {
  transformOrigin: 'bottom',
  animationName: { from: { transform: [{ scaleY: 0.05 }] }, to: { transform: [{ scaleY: 1 }] } },
  animationDuration: 500,
  animationTimingFunction: cubicBezier(0.23, 1, 0.32, 1),
} as const
