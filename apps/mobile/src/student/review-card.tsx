import { useRef, useState, type ReactNode } from 'react'
import { Platform, Pressable, StyleSheet, View } from 'react-native'
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import type { MistakeView } from '@iz/shared/mistakes/load'
import { REASON_LABEL } from '@iz/shared/mistakes/reasons'
import type { ReviewResult } from '@iz/shared/mistakes/srs'
import { radius, space, useTheme } from '@/theme/tokens'
import { ActionItem, ActionRow } from '@/ui/action-row'
import { Button } from '@/ui/button'
import { useReducedMotion } from '@/ui/motion'
import { ScreenScroll } from '@/ui/screen'
import { SwipeCard, type SwipeCardHandle } from '@/ui/swipe-card'
import { Text } from '@/ui/text'
import { Footer } from '@/ui/footer'
import { PhotoFull } from './mistake-photo'
import { answerLine } from './mistake-sheet'

const FLIP = { duration: 320, easing: Easing.bezier(0.77, 0, 0.175, 1), reduceMotion: ReduceMotion.Never }
const FADE = { duration: 150, reduceMotion: ReduceMotion.Never }

/**
 * Bir tekrar kartı (docs/mobil-ux-plan.md §6.2): önünde soru, arkasında cevap.
 * Çevrilince "Bildim" (sağa) ve "Bilemedim" (sola) kaydırmayla da verilir;
 * düğmeler hep durur. Kart ekrandan çıkınca `onAnswer`, sunucu beklenmez.
 */
export function ReviewCard({ mistake: m, progress, onAnswer }: { mistake: MistakeView; progress: ReactNode; onAnswer: (r: ReviewResult) => void }) {
  const { c, surface } = useTheme()
  const reduced = useReducedMotion()
  // İlk çevirmeden sonra soru yüzüne dönülse de cevap verilebilir.
  const [seen, setSeen] = useState(false)
  const [back, setBack] = useState(false)
  const card = useRef<SwipeCardHandle>(null)
  const turn = useSharedValue(0)

  function flip() {
    setSeen(true)
    setBack(!back)
    turn.set(withTiming(back ? 0 : 1, reduced ? FADE : FLIP))
  }

  const front = useAnimatedStyle(() =>
    reduced ? { opacity: 1 - turn.get() } : { opacity: turn.get() < 0.5 ? 1 : 0, transform: [{ perspective: 1000 }, { rotateY: `${turn.get() * 180}deg` }] }
  )
  const rear = useAnimatedStyle(() =>
    reduced ? { opacity: turn.get() } : { opacity: turn.get() < 0.5 ? 0 : 1, transform: [{ perspective: 1000 }, { rotateY: `${turn.get() * 180 - 180}deg` }] }
  )
  const face = [styles.face, surface, { backgroundColor: c.card }]
  const hidden = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const
  const answers = answerLine(m)
  return (
    <>
      <ScreenScroll contentContainerStyle={styles.content}>
        {progress}
        <SwipeCard ref={card} testID="tekrar-kaydir" enabled={seen} labels={{ left: 'Bilemedim', right: 'Bildim' }} onLeave={side => onAnswer(side === 'right' ? 'knew' : 'missed')}>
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
        </SwipeCard>
      </ScreenScroll>
      {/* Uzun çözümde de cevap düğmeleri ekranda kalır. */}
      <Footer>
        {seen ? (
          <>
            <Button label={back ? 'Soruya dön' : 'Cevabı göster'} variant="ghost" onPress={flip} />
            <ActionRow>
              <ActionItem>
                <Button label="Bilemedim" variant="secondary" onPress={() => card.current?.leave('left')} />
              </ActionItem>
              <ActionItem>
                <Button label="Bildim" onPress={() => card.current?.leave('right')} />
              </ActionItem>
            </ActionRow>
          </>
        ) : (
          <Button label="Cevabı göster" onPress={flip} />
        )}
      </Footer>
    </>
  )
}

const styles = StyleSheet.create({
  content: { padding: space[5], gap: space[4] },
  // İki yüz yan yana, ikincisi birincinin üstüne çekilir: kart uzun yüzün boyunu alır.
  stack: { flexDirection: 'row' },
  face: { width: '100%', borderRadius: radius.card, borderCurve: 'continuous', padding: space[4], gap: space[3] },
  rear: { marginLeft: '-100%' },
})
