import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated'

import { onboarding } from '@/lib/onboarding'
import { space } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Mascot } from '@/ui/mascot'
import { useReducedMotion } from '@/ui/motion'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'

const OUT = { easing: Easing.bezier(0.23, 1, 0.32, 1), reduceMotion: ReduceMotion.Never }

// KARŞILAMA (docs/mobil-ux-plan.md §5.1): sincap aşağıdan girer ve bir kez
// sallanır. Tek cümle, iki düğme; başka hiçbir şey yok.
export default function Welcome() {
  const reduced = useReducedMotion()
  const rise = useSharedValue(reduced ? 1 : 0)
  const tilt = useSharedValue(0)
  useEffect(() => {
    if (reduced) return
    rise.set(withTiming(1, { duration: 400, ...OUT }))
    tilt.set(withDelay(400, withSequence(withTiming(-5, { duration: 130, ...OUT }), withTiming(4, { duration: 160, ...OUT }), withTiming(0, { duration: 180, ...OUT }))))
  }, [reduced, rise, tilt])
  const moving = useAnimatedStyle(() => ({
    opacity: rise.get(),
    transform: [{ translateY: (1 - rise.get()) * 80 }, { rotate: `${tilt.get()}deg` }],
  }))

  return (
    <Screen>
      <View style={styles.root}>
        <View style={styles.middle}>
          <Animated.View style={[styles.mascot, moving]}>
            <Mascot pose="wave" height={220} />
          </Animated.View>
          {/* Zaten 40 pt: en büyük yazı ayarında sözcük ortadan bölünmesin. */}
          <Text variant="hero" accessibilityRole="header" maxFontSizeMultiplier={1.4} style={styles.title}>
            Çalışmanın izi kalsın.
          </Text>
        </View>
        <View style={styles.actions}>
          <Button label="Başla" onPress={() => router.push('/rol')} />
          <Button label="Hesabım var" variant="ghost" onPress={() => void onboarding.complete()} />
        </View>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, justifyContent: 'space-between', gap: space[6] },
  middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: space[6] },
  // Ayaklarının üstünde sallanır.
  mascot: { transformOrigin: 'bottom' },
  title: { textAlign: 'center' },
  actions: { gap: space[2] },
})
