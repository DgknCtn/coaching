import { useEffect, useImperativeHandle, useRef, type ReactNode, type Ref } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, { Easing, Extrapolation, interpolate, ReduceMotion, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { radius, space, useTheme } from '@/theme/tokens'
import { project } from './gesture-math'
import { useReducedMotion } from './motion'
import { Text } from './text'

const OUT = { duration: 180, easing: Easing.bezier(0.23, 1, 0.32, 1), reduceMotion: ReduceMotion.Never }
const FADE = { duration: 150, reduceMotion: ReduceMotion.Never }

export type SwipeSide = 'left' | 'right'
export type SwipeCardHandle = { /** Düğmeyle verilen karar: kart aynı yöne çıkar. */ leave: (side: SwipeSide) => void }

/**
 * İki yana kaydırılarak karar verilen kart. Kaydırma tek yol değildir: ekran
 * aynı iki kararı görünür düğmelerle de verir (`ref.leave`). Kart çıkınca
 * `onLeave`; `onSwipe` false dönerse kart yerine oturur (önce not sorulacak).
 */
export function SwipeCard({
  ref,
  testID,
  enabled = true,
  labels,
  onSwipe,
  onLeave,
  children,
}: {
  ref?: Ref<SwipeCardHandle>
  testID: string
  enabled?: boolean
  labels: Record<SwipeSide, string>
  onSwipe?: (side: SwipeSide) => boolean
  onLeave: (side: SwipeSide) => void
  children: ReactNode
}) {
  const { c } = useTheme()
  const { width } = useWindowDimensions()
  const reduced = useReducedMotion()
  const left = useRef(false)
  const x = useSharedValue(0)
  const shown = useSharedValue(0)

  useEffect(() => {
    shown.set(withTiming(1, FADE))
  }, [shown])

  const settle = (velocity: number) => {
    'worklet'
    x.set(withSpring(0, { duration: 400, dampingRatio: 0.8, velocity, reduceMotion: ReduceMotion.Never }))
  }
  function leave(side: SwipeSide) {
    if (left.current) return
    left.current = true
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    const done = (finished?: boolean) => {
      'worklet'
      if (finished) scheduleOnRN(onLeave, side)
    }
    if (reduced) shown.set(withTiming(0, FADE, done))
    else x.set(withTiming((side === 'right' ? 1 : -1) * width * 1.3, OUT, done))
  }
  function swiped(side: SwipeSide) {
    if (onSwipe && !onSwipe(side)) settle(0)
    else leave(side)
  }
  useImperativeHandle(ref, () => ({ leave }))

  const pan = usePanGesture({
    testID,
    enabled,
    activeOffsetX: [-12, 12],
    failOffsetY: [-12, 12],
    onUpdate: e => {
      'worklet'
      x.set(e.translationX)
    },
    onDeactivate: e => {
      'worklet'
      // Karar yola değil, kartın varacağı yere göre: kısa ama hızlı çekiş de sayılır.
      const end = e.translationX + project(e.velocityX)
      if (Math.abs(end) > width * 0.35 && end * e.translationX > 0) scheduleOnRN(swiped, end > 0 ? 'right' : 'left')
      else settle(e.velocityX)
    },
  })

  const move = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateX: x.get() }, { rotate: `${reduced ? 0 : interpolate(x.get(), [-width, width], [-8, 8], Extrapolation.CLAMP)}deg` }],
  }))
  const right = useAnimatedStyle(() => ({ opacity: interpolate(x.get(), [0, width * 0.25], [0, 1], Extrapolation.CLAMP) }))
  const wrong = useAnimatedStyle(() => ({ opacity: interpolate(x.get(), [-width * 0.25, 0], [1, 0], Extrapolation.CLAMP) }))
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={move}>
        {children}
        <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Animated.View style={[styles.stamp, { left: space[4], borderColor: c.success, backgroundColor: c.card }, right]}>
            <Text tone="success" style={styles.bold}>
              {labels.right}
            </Text>
          </Animated.View>
          <Animated.View style={[styles.stamp, { right: space[4], borderColor: c.mutedForeground, backgroundColor: c.card }, wrong]}>
            <Text tone="muted" style={styles.bold}>
              {labels.left}
            </Text>
          </Animated.View>
        </View>
      </Animated.View>
    </GestureDetector>
  )
}

const styles = StyleSheet.create({
  stamp: { position: 'absolute', bottom: space[4], borderWidth: 2, borderRadius: radius.lg, borderCurve: 'continuous', paddingHorizontal: space[3], paddingVertical: space[1] },
  bold: { fontWeight: '700' },
})
