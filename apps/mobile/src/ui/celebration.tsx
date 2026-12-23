import { useEffect, useRef, type ReactNode } from 'react'
import { AccessibilityInfo, Modal, ScrollView, StyleSheet, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import { StatusBar } from 'expo-status-bar'
import Animated, { cubicBezier } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { brandColors, subjectColors } from '@iz/shared/design-tokens'
import { space, useTheme } from '@/theme/tokens'
import { useLargeText } from './action-row'
import { Button } from './button'
import { Mascot } from './mascot'
import { useReducedMotion } from './motion'
import { Text } from './text'
import { WindowInsets } from './window-insets'

const AUTO_CLOSE_MS = 6000
const DISK = 280
/** Büyük yazıda çizim küçülür: söz ve iz ilk bakışta görünsün. */
const SMALL = 0.65
const EASE_OUT = cubicBezier(0.23, 1, 0.32, 1)

// Yerleri sabit: rastgele değer her çizimde kâğıtları sıçratır. x, y diskin
// ortasına göre; zemin iki temada da koyu olduğu için açık temanın renkleri.
const PAPER = [subjectColors.light.yellow, '#FFFFFF', brandColors.light.brandSurface]
const CONFETTI = [
  [-150, -96, -24],
  [-118, -150, 18],
  [-62, -178, -8],
  [8, -190, 30],
  [70, -172, -20],
  [124, -142, 12],
  [154, -84, -34],
  [-164, -20, 40],
  [166, -10, 22],
] as const

/**
 * TAM EKRAN BAŞARI ANI: günde en çok bir kez, metni yalnız doğru veriyle
 * kurulur (docs/mobil-ux-plan.md §6.2, §7). "Devam" ile, dokunulmazsa 6
 * saniyede kapanır; ekran okuyucu açıksa kendiliğinden kapanmaz.
 * "Hareketi azalt" açıkken yalnız 150 ms'lik solma.
 */
export function Celebration({ visible, title, message, children, onClose }: { visible: boolean; title: string; message?: string; children?: ReactNode; onClose: () => void }) {
  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      {visible ? (
        <WindowInsets>
          <Scene title={title} message={message} onClose={onClose}>
            {children}
          </Scene>
        </WindowInsets>
      ) : null}
    </Modal>
  )
}

function Scene({ title, message, children, onClose }: { title: string; message?: string; children?: ReactNode; onClose: () => void }) {
  const { c } = useTheme()
  const insets = useSafeAreaInsets()
  const reduced = useReducedMotion()
  const large = useLargeText()
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    let timer: ReturnType<typeof setTimeout> | undefined
    let gone = false
    void AccessibilityInfo.isScreenReaderEnabled().then(reading => {
      if (!reading && !gone) timer = setTimeout(() => close.current(), AUTO_CLOSE_MS)
    })
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [])

  /** Açılışta bir kez oynar; azaltılmış harekette yalnız opaklık. */
  const enter = (from: { y?: number; scale?: number }, ms: number, delay = 0) => ({
    animationName: {
      from: reduced ? { opacity: 0 } : { opacity: 0, transform: [{ translateY: from.y ?? 0 }, { scale: from.scale ?? 1 }] },
      to: reduced ? { opacity: 1 } : { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
    },
    animationDuration: reduced ? 150 : ms,
    animationDelay: reduced ? 0 : delay,
    animationTimingFunction: EASE_OUT,
    animationFillMode: 'both' as const,
  })
  const color = c.celebrateForeground

  return (
    <Animated.View accessibilityViewIsModal style={[styles.root, { backgroundColor: c.celebrate }, enter({}, 180)]}>
      <StatusBar style="light" />
      <ScrollView style={styles.root} contentContainerStyle={[styles.content, { paddingTop: insets.top + space[6] }]}>
        <View style={[styles.stage, large && styles.small]}>
          {CONFETTI.map(([x, y, turn], i) => (
            <Animated.View key={i} style={[styles.spot, { transform: [{ translateX: x }, { translateY: y }] }]}>
              <Animated.View style={enter({ y: -60 }, 700, 120 + i * 40)}>
                <View style={[styles.paper, { backgroundColor: PAPER[i % PAPER.length], transform: [{ rotate: `${turn}deg` }] }]} />
              </Animated.View>
            </Animated.View>
          ))}
          <Animated.View style={[styles.disk, enter({ scale: 0.9 }, 320)]} />
          <Animated.View style={enter({ y: 28 }, 420, 100)}>
            <Mascot pose="cheer" height={210} />
          </Animated.View>
        </View>
        <View style={styles.text}>
          <Text variant="heading" accessibilityRole="header" style={[styles.center, { color }]}>
            {title}
          </Text>
          {message ? <Text style={[styles.center, { color }]}>{message}</Text> : null}
        </View>
        {children}
      </ScrollView>
      {/* Kaydırılan bölümün dışında: yazı ne kadar büyük olsa da görünür. */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + space[5] }]}>
        <Button variant="onBrand" label="Devam" onPress={onClose} />
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', gap: space[6], paddingHorizontal: space[5], paddingBottom: space[4] },
  stage: { height: DISK + 60, alignItems: 'center', justifyContent: 'center' },
  small: { height: (DISK + 60) * SMALL, transform: [{ scale: SMALL }] },
  spot: { position: 'absolute' },
  paper: { width: 9, height: 18, borderRadius: 3 },
  disk: { position: 'absolute', width: DISK, height: DISK, borderRadius: DISK / 2, backgroundColor: brandColors.light.brandSurface },
  text: { gap: space[2] },
  center: { textAlign: 'center' },
  footer: { paddingTop: space[3], paddingHorizontal: space[5] },
})
