import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import Animated, { cubicBezier } from 'react-native-reanimated'
import { subjectTone } from '@iz/shared/subject-tone'
import { MIN_TOUCH, radius, space, subjectColors, useTheme } from '@/theme/tokens'
import { Arrow, Icon } from './icon'
import { useReducedMotion } from './motion'
import { PressableScale } from './pressable-scale'
import { Text } from './text'

const CIRCLE = 34
/** Sıradaki işin dairesi: ekrandaki tek ana iş ona dokunmak. */
const CIRCLE_NOW = 44
const FILL_MS = 180
const EASE_OUT = cubicBezier(0.23, 1, 0.32, 1)

/** Dokunulan noktanın penceredeki yeri: palamut oradan havalanır. */
export type TouchPoint = { x: number; y: number }

/**
 * Bir iş (docs/mobil-ux-plan.md §4.3): ders şeridi, ders, kitap, sayfa ve
 * onay dairesi. Şerit rengi derse bağlı, ders adı her zaman yazılı. Biten
 * işin üstü çizilir; yazı soldurulmaz, okunur kalır (AA).
 */
export function WorkCard({
  subject,
  title,
  detail,
  now = false,
  done,
  disabled = false,
  onToggle,
  onOpen,
  children,
  testID,
}: {
  subject: string | null
  title: string
  detail: string
  /** Sıradaki iş: başlığı büyük, içi geniş. Listede bir tane. */
  now?: boolean
  done: boolean
  disabled?: boolean
  /** Verilmezse daire yok: maddeli ve süreli iş ayrıntısında ilerler. */
  onToggle?: (done: boolean, at?: TouchPoint) => void
  onOpen?: () => void
  /** Kartın altındaki ek satır: not, geri gönderme nedeni. */
  children?: ReactNode
  testID?: string
}) {
  const { scheme, surface } = useTheme()
  const name = [title, detail].filter(Boolean).join(', ')
  const crossed = done ? styles.crossed : null
  const body = (
    <>
      {subject ? (
        <Text variant="caption" tone="muted">
          {subject}
        </Text>
      ) : null}
      <Text variant={now ? 'title' : 'body'} style={[styles.title, crossed]}>
        {title}
      </Text>
      {detail ? (
        <Text variant="small" tone="muted" style={crossed}>
          {detail}
        </Text>
      ) : null}
    </>
  )
  return (
    <View testID={testID} style={[surface, styles.card, now && styles.now, done && { boxShadow: undefined }]}>
      <View style={styles.row}>
        <View testID={testID ? `${testID}-serit` : undefined} accessibilityElementsHidden importantForAccessibility="no" style={[styles.strip, { backgroundColor: subjectColors[scheme][subjectTone(subject)] }]} />
        {onOpen ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${subject ? `${subject}. ` : ''}${name}. Ayrıntıyı aç`}
            onPress={onOpen}
            style={({ pressed }) => [styles.body, pressed && { opacity: 0.7 }]}
          >
            {body}
          </Pressable>
        ) : (
          <View style={styles.body}>{body}</View>
        )}
        {onToggle ? (
          <CheckCircle now={now} done={done} disabled={disabled} label={`${name}: bitti`} onToggle={onToggle} />
        ) : (
          <View style={styles.touch}>
            <Arrow to="right" />
          </View>
        )}
      </View>
      {children ? <View style={styles.extra}>{children}</View> : null}
    </View>
  )
}

/** Onay dairesi: 34'lük daire, 48'lik dokunma alanı. */
export function CheckCircle({ done, disabled = false, now = false, label, onToggle }: { done: boolean; disabled?: boolean; now?: boolean; label: string; onToggle: (done: boolean, at?: TouchPoint) => void }) {
  const { c } = useTheme()
  const reduced = useReducedMotion()
  const size = now ? CIRCLE_NOW : CIRCLE
  const round = { width: size, height: size, borderRadius: size / 2 }
  return (
    <PressableScale
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done, disabled }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={e => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
        // Ekran okuyucuyla etkinleştirmede nokta gelmez.
        const { pageX, pageY } = e?.nativeEvent ?? {}
        if (pageX && pageY) onToggle(!done, { x: pageX, y: pageY })
        else onToggle(!done)
      }}
      style={[styles.touch, disabled && { opacity: 0.6 }]}
    >
      <View style={[styles.circle, round, { borderColor: done ? c.success : now ? c.primary : c.mutedForeground }]}>
        <Animated.View
          style={[
            styles.fill,
            {
              borderRadius: size / 2,
              backgroundColor: c.success,
              opacity: done ? 1 : 0,
              transform: [{ scale: done || reduced ? 1 : 0.9 }],
              transitionProperty: ['opacity', 'transform'],
              transitionDuration: FILL_MS,
              transitionTimingFunction: EASE_OUT,
            },
          ]}
        >
          <Icon name={{ ios: 'checkmark', android: 'check' }} size={now ? 22 : 17} color="primaryForeground" />
        </Animated.View>
      </View>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  card: { paddingVertical: space[3], paddingLeft: space[3], paddingRight: space[2], gap: space[2] },
  now: { paddingVertical: space[5] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  strip: { alignSelf: 'stretch', width: 5, borderRadius: radius.full },
  body: { flex: 1, minHeight: MIN_TOUCH, justifyContent: 'center', gap: 1 },
  title: { fontWeight: '600' },
  crossed: { textDecorationLine: 'line-through' },
  // Şeridin genişliği ve boşluğu kadar içeride: ek satır başlıkla hizalı.
  extra: { paddingLeft: 5 + space[3], paddingRight: space[2], gap: space[1] },
  touch: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  circle: { borderWidth: 2 },
  fill: { position: 'absolute', inset: -2, alignItems: 'center', justifyContent: 'center' },
})
