import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, { Easing, Extrapolation, interpolate, ReduceMotion, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import type { MistakeView } from '@iz/shared/mistakes/load'
import { REASON_LABEL } from '@iz/shared/mistakes/reasons'
import type { ReviewResult } from '@iz/shared/mistakes/srs'
import { radius, space, useTheme } from '@/theme/tokens'
import { ActionItem, ActionRow } from '@/ui/action-row'
import { Button } from '@/ui/button'
import { project } from '@/ui/gesture-math'
import { useReducedMotion } from '@/ui/motion'
import { ScreenScroll } from '@/ui/screen'
import { Text } from '@/ui/text'
import { PhotoFull } from './mistake-photo'
import { answerLine } from './mistake-sheet'

const FLIP = { duration: 320, easing: Easing.bezier(0.77, 0, 0.175, 1), reduceMotion: ReduceMotion.Never }
const OUT = { duration: 180, easing: Easing.bezier(0.23, 1, 0.32, 1), reduceMotion: ReduceMotion.Never }
const FADE = { duration: 150, reduceMotion: ReduceMotion.Never }

/**
 * Bir tekrar kartı (docs/mobil-ux-plan.md §6.2): önünde soru, arkasında cevap.
 * Çevrilince "Bildim" (sağa) ve "Bilemedim" (sola) kaydırmayla da verilir;
 * düğmeler hep durur. Kart ekrandan çıkınca `onAnswer`, sunucu beklenmez.
 */
export function ReviewCard({ mistake: m, progress, onAnswer }: { mistake: MistakeView; progress: ReactNode; onAnswer: (r: ReviewResult) => void }) {
  const { c, surface } = useTheme()
  const { width } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const reduced = useReducedMotion()
  // İlk çevirmeden sonra soru yüzüne dönülse de cevap verilebilir.
  const [seen, setSeen] = useState(false)
  const [back, setBack] = useState(false)
  const answered = useRef(false)
  const turn = useSharedValue(0)
  const x = useSharedValue(0)
  const shown = useSharedValue(0)

  useEffect(() => {
    shown.set(withTiming(1, FADE))
  }, [shown])

  function flip() {
    if (answered.current) return
    setSeen(true)
    setBack(!back)
    turn.set(withTiming(back ? 0 : 1, reduced ? FADE : FLIP))
  }

  function answer(result: ReviewResult) {
    if (answered.current) return
    answered.current = true
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    const done = (finished?: boolean) => {
      'worklet'
      if (finished) scheduleOnRN(onAnswer, result)
    }
    if (reduced) shown.set(withTiming(0, FADE, done))
    else x.set(withTiming((result === 'knew' ? 1 : -1) * width * 1.3, OUT, done))
  }

  const pan = usePanGesture({
    testID: 'tekrar-kaydir',
    enabled: seen,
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
      if (Math.abs(end) > width * 0.35 && end * e.translationX > 0) scheduleOnRN(answer, end > 0 ? 'knew' : 'missed')
      else x.set(withSpring(0, { duration: 400, dampingRatio: 0.8, velocity: e.velocityX, reduceMotion: ReduceMotion.Never }))
    },
  })

  const move = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateX: x.get() }, { rotate: `${reduced ? 0 : interpolate(x.get(), [-width, width], [-8, 8], Extrapolation.CLAMP)}deg` }],
  }))
  const front = useAnimatedStyle(() =>
    reduced ? { opacity: 1 - turn.get() } : { opacity: turn.get() < 0.5 ? 1 : 0, transform: [{ perspective: 1000 }, { rotateY: `${turn.get() * 180}deg` }] }
  )
  const rear = useAnimatedStyle(() =>
    reduced ? { opacity: turn.get() } : { opacity: turn.get() < 0.5 ? 0 : 1, transform: [{ perspective: 1000 }, { rotateY: `${turn.get() * 180 - 180}deg` }] }
  )
  const knew = useAnimatedStyle(() => ({ opacity: interpolate(x.get(), [0, width * 0.25], [0, 1], Extrapolation.CLAMP) }))
  const missed = useAnimatedStyle(() => ({ opacity: interpolate(x.get(), [-width * 0.25, 0], [1, 0], Extrapolation.CLAMP) }))

  const face = [styles.face, surface, { backgroundColor: c.card }]
  const hidden = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const
  const answers = answerLine(m)
  return (
    <>
      <ScreenScroll contentContainerStyle={styles.content}>
        {progress}
        <GestureDetector gesture={pan}>
          <Animated.View style={move}>
            {/* Ekran okuyucu yüzün içini okur; çevirme alttaki düğmelerde. */}
            <Pressable accessible={false} onPress={flip} style={styles.stack}>
              <Animated.View style={[face, front]} {...(back ? hidden : {})}>
                <Text variant="title">{m.topic ?? m.subject}</Text>
                <Text variant="small" tone="muted">
                  {[m.topic ? m.subject : null, m.source, m.page_ref, REASON_LABEL[m.reason]].filter(Boolean).join(' · ')}
                </Text>
                {m.questionPhotoUrl ? <PhotoFull photo={{ url: m.questionPhotoUrl, path: m.question_photo_path }} label="Soru fotoğrafı" /> : null}
              </Animated.View>
              <Animated.View style={[face, styles.rear, rear]} {...(back ? {} : hidden)}>
                <Text variant="title">{answers ?? 'Cevap yazılmamış'}</Text>
                {m.solution_note ? <Text>{m.solution_note}</Text> : null}
                {m.solutionPhotoUrl ? <PhotoFull photo={{ url: m.solutionPhotoUrl, path: m.solution_photo_path }} label="Çözüm fotoğrafı" /> : null}
                {m.teacher_note ? (
                  <Text variant="small" tone="muted">
                    Öğretmeninin notu: {m.teacher_note}
                  </Text>
                ) : null}
              </Animated.View>
            </Pressable>
            <View pointerEvents="none" style={StyleSheet.absoluteFill} {...hidden}>
              <Animated.View style={[styles.stamp, { left: space[4], borderColor: c.success, backgroundColor: c.card }, knew]}>
                <Text tone="success" style={styles.bold}>
                  Bildim
                </Text>
              </Animated.View>
              <Animated.View style={[styles.stamp, { right: space[4], borderColor: c.mutedForeground, backgroundColor: c.card }, missed]}>
                <Text tone="muted" style={styles.bold}>
                  Bilemedim
                </Text>
              </Animated.View>
            </View>
          </Animated.View>
        </GestureDetector>
      </ScreenScroll>
      {/* Uzun çözümde de cevap düğmeleri ekranda kalır. */}
      <View style={[styles.footer, { borderTopColor: c.border, paddingBottom: space[3] + (Platform.OS === 'ios' ? insets.bottom : 0) }]}>
        {seen ? (
          <>
            <Button label={back ? 'Soruya dön' : 'Cevabı göster'} variant="ghost" onPress={flip} />
            <ActionRow>
              <ActionItem>
                <Button label="Bilemedim" variant="secondary" onPress={() => answer('missed')} />
              </ActionItem>
              <ActionItem>
                <Button label="Bildim" onPress={() => answer('knew')} />
              </ActionItem>
            </ActionRow>
          </>
        ) : (
          <Button label="Cevabı göster" onPress={flip} />
        )}
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  content: { padding: space[5], gap: space[4] },
  // İki yüz yan yana, ikincisi birincinin üstüne çekilir: kart uzun yüzün boyunu alır.
  stack: { flexDirection: 'row' },
  face: { width: '100%', borderRadius: radius.card, borderCurve: 'continuous', padding: space[4], gap: space[3] },
  rear: { marginLeft: '-100%' },
  stamp: { position: 'absolute', bottom: space[4], borderWidth: 2, borderRadius: radius.lg, borderCurve: 'continuous', paddingHorizontal: space[3], paddingVertical: space[1] },
  bold: { fontWeight: '700' },
  footer: { gap: space[2], paddingHorizontal: space[5], paddingTop: space[3], borderTopWidth: StyleSheet.hairlineWidth },
})
