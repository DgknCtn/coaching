import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'
import { todayDateString } from '@iz/shared/homework-status'
import type { TrailDay } from '@iz/shared/week-trail'
import { space } from '@/theme/tokens'
import { Card } from '@/ui/card'
import { useReducedMotion } from '@/ui/motion'
import { Text } from '@/ui/text'
import { WeekTrail } from '@/ui/week-trail'

const FLY = { duration: 400, easing: Easing.bezier(0.77, 0, 0.175, 1), reduceMotion: ReduceMotion.Never }
const FADE = { duration: 150, reduceMotion: ReduceMotion.Never }
/** Kart okunacak kadar durur, uçar, iz bir an görünür. */
const REST = 250
const CLOSE = REST + FLY.duration + 350

/**
 * Yayınlanan ödev öğrencinin haftasına uçar (docs/mobil-ux-plan.md §6.1).
 * Kayıt bitmiştir; hareket yalnız nereye gittiğini gösterir. Teslim günü bu
 * haftada değilse kart izin ortasına gider.
 */
export function FlyToWeek({ name, trail, due, title, what, onDone }: { name: string; trail: TrailDay[]; due: string; title: string; what: string; onDone: () => void }) {
  const reduced = useReducedMotion()
  const [width, setWidth] = useState(0)
  const go = useSharedValue(0)
  const index = trail.findIndex(d => d.date === due)
  const x = index < 0 ? 0 : ((index + 0.5) / trail.length - 0.5) * width

  useEffect(() => {
    go.set(withDelay(REST, withTiming(1, reduced ? FADE : FLY)))
    const t = setTimeout(onDone, CLOSE)
    return () => clearTimeout(t)
    // Bir kez, açılışta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const fly = useAnimatedStyle(() =>
    reduced
      ? { opacity: 1 - go.get() }
      : { opacity: go.get() < 0.6 ? 1 : (1 - go.get()) / 0.4, transform: [{ translateX: x * go.get() }, { translateY: -130 * go.get() }, { scale: 1 - 0.85 * go.get() }] }
  )
  return (
    <View style={styles.wrap} onLayout={e => setWidth(e.nativeEvent.layout.width)} accessibilityLiveRegion="polite">
      <Text variant="title">{name}: ödev haftasına eklendi</Text>
      <WeekTrail days={trail} today={todayDateString()} />
      <Animated.View style={fly}>
        <Card style={styles.card}>
          <Text style={styles.bold}>{title}</Text>
          <Text variant="small" tone="muted">
            {what}
          </Text>
        </Card>
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: space[5] },
  card: { padding: space[4], gap: space[1] },
  bold: { fontWeight: '600' },
})
