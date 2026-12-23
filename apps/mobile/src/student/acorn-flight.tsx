import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { cubicBezier, Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Acorn } from '@/ui/acorn'
import { useReducedMotion } from '@/ui/motion'
import { Text } from '@/ui/text'
import type { TouchPoint } from '@/ui/work-card'

// PALAMUTUN SAYACA UÇMASI (docs/mobil-ux-plan.md §7): "Bitti" dairesinden
// sayaca, 420 ms. Kayıt bunu beklemez, bu da kaydı beklemez. "Hareketi
// azalt" açıkken uçmaz; sayı yerinde değişir.

const FLIGHT_MS = 420
const SIZE = 26
const EASE_OUT = cubicBezier(0.23, 1, 0.32, 1)

type Box = ComponentRef<typeof View>
type Flight = { launch: (from: TouchPoint | undefined) => void; target: RefObject<Box | null> }
const FlightContext = createContext<Flight | null>(null)

/** Palamutu `from` noktasından havalandırır; ekranda sayaç yoksa bir şey yapmaz. */
export function useAcornLaunch() {
  return useContext(FlightContext)?.launch
}

export function AcornFlight({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion()
  const root = useRef<Box>(null)
  const target = useRef<Box>(null)
  const x = useSharedValue(0)
  const y = useSharedValue(0)
  const seen = useSharedValue(0)

  const launch = useCallback(
    (from: TouchPoint | undefined) => {
      if (reduced || !from) return
      root.current?.measureInWindow((rootX, rootY) =>
        target.current?.measureInWindow((toX, toY, _w, height) => {
          x.set(from.x - rootX - SIZE / 2)
          y.set(from.y - rootY - SIZE / 2)
          seen.set(1)
          // Yatay ve düşey eğriler ayrı: düz çizgi değil, hafif bir yay.
          x.set(withTiming(toX - rootX + space[2], { duration: FLIGHT_MS, easing: Easing.bezier(0.77, 0, 0.175, 1) }))
          y.set(withTiming(toY - rootY + (height - SIZE) / 2, { duration: FLIGHT_MS, easing: Easing.bezier(0.23, 1, 0.32, 1) }))
          seen.set(withDelay(FLIGHT_MS - 60, withTiming(0, { duration: 60 })))
        })
      )
    },
    [reduced, x, y, seen]
  )
  const style = useAnimatedStyle(() => ({ opacity: seen.get(), transform: [{ translateX: x.get() }, { translateY: y.get() }] }))
  const flight = useMemo(() => ({ launch, target }), [launch])

  return (
    <FlightContext.Provider value={flight}>
      <View ref={root} collapsable={false} style={styles.flex}>
        {children}
        <Animated.View pointerEvents="none" style={[styles.acorn, style]}>
          <Acorn size={SIZE} />
        </Animated.View>
      </View>
    </FlightContext.Provider>
  )
}

/** Toplam palamut. Artınca sayı, palamut konunca değişir ve hafifçe büyür. */
export function AcornCount({ value, onPress }: { value: number; onPress: () => void }) {
  const { c } = useTheme()
  const reduced = useReducedMotion()
  const target = useContext(FlightContext)?.target
  const [initial] = useState(value)
  const [shown, setShown] = useState(value)
  useEffect(() => {
    if (value === shown) return
    const t = setTimeout(() => setShown(value), value > shown && !reduced ? FLIGHT_MS - 60 : 0)
    return () => clearTimeout(t)
  }, [value, shown, reduced])

  return (
    <Pressable
      ref={target}
      accessibilityRole="button"
      accessibilityLabel={`${value} palamut. İlerlemeni aç`}
      onPress={onPress}
      style={({ pressed }) => [styles.count, { backgroundColor: pressed ? c.muted : c.card }]}
    >
      <Acorn size={22} />
      <Animated.View key={shown} style={reduced || shown === initial ? undefined : POP}>
        <Text style={styles.number}>{shown}</Text>
      </Animated.View>
    </Pressable>
  )
}

const POP = {
  animationName: { from: { transform: [{ scale: 1.25 }] }, to: { transform: [{ scale: 1 }] } },
  animationDuration: 200,
  animationTimingFunction: EASE_OUT,
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  acorn: { position: 'absolute', left: 0, top: 0 },
  count: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: space[1], paddingLeft: space[2], paddingRight: space[3], borderRadius: radius.full, borderCurve: 'continuous' },
  number: { fontWeight: '700', fontVariant: ['tabular-nums'] },
})
