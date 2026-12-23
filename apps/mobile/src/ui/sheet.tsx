import { useEffect, useRef, useState, type ReactNode } from 'react'
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native'
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler'
import Animated, { Easing, Extrapolation, interpolate, ReduceMotion, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { project, rubberband } from './gesture-math'
import { useReducedMotion } from './motion'
import { Text } from './text'
import { ToastHost } from './toast'
import { WindowInsets } from './window-insets'

const OPEN = { duration: 300, easing: Easing.bezier(0.32, 0.72, 0, 1), reduceMotion: ReduceMotion.Never }
const FADE = { duration: 150, reduceMotion: ReduceMotion.Never }

/**
 * ALT SAYFA (docs/mobil-ux-plan.md §4.4): giriş formu ve ayrıntı burada
 * açılır. İçeriği kadar yüksek. Aşağı çekerek, dışına dokunarak, "Kapat" ya
 * da geri tuşuyla kapanır. "Hareketi azalt" açıkken kaymaz, solar.
 */
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: ReactNode }) {
  // Kapanma hareketi bitene kadar çizili kalır.
  const [shown, setShown] = useState(visible)
  if (visible && !shown) setShown(true)
  return (
    <Modal visible={shown} transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      {shown ? (
        <WindowInsets>
          <Panel open={visible} title={title} onClose={onClose} onGone={() => setShown(false)}>
            {children}
          </Panel>
        </WindowInsets>
      ) : null}
    </Modal>
  )
}

function Panel({ open, title, onClose, onGone, children }: { open: boolean; title: string; onClose: () => void; onGone: () => void; children: ReactNode }) {
  const { c } = useTheme()
  const insets = useSafeAreaInsets()
  const window = useWindowDimensions()
  const reduced = useReducedMotion()
  const placed = useRef(false)
  const height = useSharedValue(0)
  /** Açık yerinden aşağı uzaklık: 0 açık, yüksekliği kadar kapalı. */
  const y = useSharedValue(window.height)
  const from = useSharedValue(0)
  const speed = useSharedValue(0)

  function onLayout(e: LayoutChangeEvent) {
    height.set(e.nativeEvent.layout.height)
    if (placed.current) return
    placed.current = true
    y.set(e.nativeEvent.layout.height)
    y.set(withTiming(0, reduced ? FADE : OPEN))
  }

  const gone = useRef(onGone)
  useEffect(() => {
    gone.current = onGone
  })
  useEffect(() => {
    if (open) {
      if (placed.current) y.set(withTiming(0, OPEN))
      return
    }
    const end = () => gone.current()
    const done = (finished?: boolean) => {
      'worklet'
      if (finished) scheduleOnRN(end)
    }
    const to = height.get() || window.height
    y.set(
      reduced
        ? withTiming(to, FADE, done)
        : withSpring(to, { duration: 280, dampingRatio: 1, velocity: speed.get(), overshootClamping: true, reduceMotion: ReduceMotion.Never }, done)
    )
    // Yalnız açılıp kapanınca: boy değişince yeniden oynamaz.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const pan = usePanGesture({
    testID: 'sayfa-cek',
    activeOffsetY: [-10, 10],
    onActivate: () => {
      'worklet'
      from.set(y.get())
    },
    onUpdate: e => {
      'worklet'
      const next = from.get() + e.translationY
      y.set(next >= 0 ? next : rubberband(next, height.get()))
    },
    onDeactivate: e => {
      'worklet'
      // Kısa ama hızlı bir çekiş de kapatır: karar yola değil, varacağı yere göre.
      if (y.get() + project(e.velocityY) > height.get() * 0.4) {
        speed.set(e.velocityY)
        scheduleOnRN(onClose)
      } else {
        y.set(withSpring(0, { duration: 300, dampingRatio: 0.8, velocity: e.velocityY, reduceMotion: ReduceMotion.Never }))
      }
    },
  })

  const dim = useAnimatedStyle(() => ({ opacity: interpolate(y.get(), [0, height.get() || 1], [1, 0], Extrapolation.CLAMP) }))
  const move = useAnimatedStyle(() =>
    reduced ? { opacity: interpolate(y.get(), [0, height.get() || 1], [1, 0], Extrapolation.CLAMP) } : { transform: [{ translateY: y.get() }] }
  )

  return (
    <GestureHandlerRootView style={styles.root}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.dim, dim]} />
      <KeyboardAvoidingView behavior="padding" style={styles.stage}>
        {/* Görünen "Kapat" düğmesi yeter; ekran okuyucuya ikinci kez söylenmez. */}
        <Pressable style={styles.outside} onPress={onClose} accessible={false} importantForAccessibility="no-hide-descendants" />
        <Animated.View
          testID="sayfa"
          accessibilityViewIsModal
          onLayout={onLayout}
          style={[styles.panel, { backgroundColor: c.background, maxHeight: window.height - insets.top - space[4], paddingBottom: insets.bottom + space[4] }, move]}
        >
          {/* Klavyenin arkası: iOS'un saydam klavyesinden uygulama görünmesin. */}
          <View style={[styles.below, { backgroundColor: c.background }]} />
          <GestureDetector gesture={pan}>
            <View collapsable={false}>
              <View style={[styles.grabber, { backgroundColor: c.trailRest }]} />
              <View style={styles.header}>
                <Text variant="title" accessibilityRole="header" style={styles.flex}>
                  {title}
                </Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Kapat" hitSlop={8} onPress={onClose} style={styles.close}>
                  <Text tone="primary" style={{ fontWeight: '600' }}>
                    Kapat
                  </Text>
                </Pressable>
              </View>
            </View>
          </GestureDetector>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
      {/* Android'de bu pencere kökteki bildirimin üstünde kalır. */}
      {Platform.OS === 'android' ? <ToastHost /> : null}
    </GestureHandlerRootView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  dim: { backgroundColor: 'rgba(0,0,0,0.4)' },
  stage: { flex: 1, justifyContent: 'flex-end' },
  outside: { ...StyleSheet.absoluteFill },
  flex: { flex: 1 },
  panel: { flexShrink: 1, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, borderCurve: 'continuous' },
  below: { position: 'absolute', top: '100%', left: 0, right: 0, height: 600 },
  grabber: { alignSelf: 'center', width: 36, height: 5, borderRadius: radius.full, marginTop: space[2] },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[5], paddingTop: space[2], paddingBottom: space[3] },
  close: { minHeight: MIN_TOUCH, justifyContent: 'center' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { paddingHorizontal: space[5], paddingBottom: space[1], gap: space[4] },
})
