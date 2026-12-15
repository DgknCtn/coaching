import { useEffect, useState } from 'react'
import { Animated, StyleSheet, View, type DimensionValue } from 'react-native'
import { radius, space, useTheme } from '@/theme/tokens'
import { useReducedMotion } from './motion'

/** Yükleniyor yer tutucusu. "Hareketi azalt" açıkken nabız yok. */
export function Skeleton({ width = '100%', height = 16, round = false }: { width?: DimensionValue; height?: number; round?: boolean }) {
  const { c } = useTheme()
  const reduced = useReducedMotion()
  const [pulse] = useState(() => new Animated.Value(1))
  useEffect(() => {
    if (reduced) return
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.45, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    )
    loop.start()
    return () => loop.stop()
  }, [pulse, reduced])
  return (
    <Animated.View
      style={{ width, height, opacity: pulse, backgroundColor: c.muted, borderRadius: round ? height / 2 : radius.md }}
    />
  )
}

/** Hazır liste iskeleti: avatar + iki satır, `rows` kadar. Ekran okuyucuya "Yükleniyor". */
export function SkeletonList({ rows = 4 }: { rows?: number }) {
  return (
    <View accessible accessibilityLabel="Yükleniyor" accessibilityRole="progressbar" style={styles.list}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.row}>
          <Skeleton width={40} height={40} round />
          <View style={styles.lines}>
            <Skeleton width="70%" />
            <Skeleton width="45%" height={12} />
          </View>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  list: { gap: space[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  lines: { flex: 1, gap: space[2] },
})
