import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import Animated, { cubicBezier } from 'react-native-reanimated'
import { subjectTone } from '@iz/shared/subject-tone'
import { MIN_TOUCH, radius, space, subjectColors, useTheme } from '@/theme/tokens'
import { Icon } from './icon'
import { useReducedMotion } from './motion'
import { PressableScale } from './pressable-scale'
import { Text } from './text'

const CIRCLE = 34
const FILL_MS = 180
const EASE_OUT = cubicBezier(0.23, 1, 0.32, 1)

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
  onToggle: (done: boolean) => void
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
        <CheckCircle done={done} disabled={disabled} label={`${name}: bitti`} onToggle={onToggle} />
      </View>
      {children}
    </View>
  )
}

/** Onay dairesi: 34'lük daire, 48'lik dokunma alanı. */
export function CheckCircle({ done, disabled = false, label, onToggle }: { done: boolean; disabled?: boolean; label: string; onToggle: (done: boolean) => void }) {
  const { c } = useTheme()
  const reduced = useReducedMotion()
  return (
    <PressableScale
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done, disabled }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
        onToggle(!done)
      }}
      style={[styles.touch, disabled && { opacity: 0.6 }]}
    >
      <View style={[styles.circle, { borderColor: done ? c.success : c.mutedForeground }]}>
        <Animated.View
          style={[
            styles.fill,
            {
              backgroundColor: c.success,
              opacity: done ? 1 : 0,
              transform: [{ scale: done || reduced ? 1 : 0.9 }],
              transitionProperty: ['opacity', 'transform'],
              transitionDuration: FILL_MS,
              transitionTimingFunction: EASE_OUT,
            },
          ]}
        >
          <Icon name={{ ios: 'checkmark', android: 'check' }} size={17} color="primaryForeground" />
        </Animated.View>
      </View>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  card: { paddingVertical: space[3], paddingLeft: space[3], paddingRight: space[2], gap: space[2] },
  now: { paddingVertical: space[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  strip: { alignSelf: 'stretch', width: 5, borderRadius: radius.full },
  body: { flex: 1, minHeight: MIN_TOUCH, justifyContent: 'center', gap: 1 },
  title: { fontWeight: '600' },
  crossed: { textDecorationLine: 'line-through' },
  touch: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  circle: { width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, borderWidth: 2 },
  fill: { position: 'absolute', inset: -2, borderRadius: CIRCLE / 2, alignItems: 'center', justifyContent: 'center' },
})
