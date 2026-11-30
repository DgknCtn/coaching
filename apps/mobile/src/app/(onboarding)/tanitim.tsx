import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { SymbolView } from 'expo-symbols'

import { SLIDES } from '@/features/onboarding-copy'
import { onboarding, useOnboardingRole } from '@/lib/onboarding'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'

// Rolüne özel tanıtım; "Atla" her ekranda. Bitince bir daha gösterilmez.
export default function Intro() {
  const role = useOnboardingRole() ?? 'teacher'
  const slides = SLIDES[role]
  const [i, setI] = useState(0)
  const { c } = useTheme()
  const slide = slides[i]
  const last = i === slides.length - 1
  const finish = () => void onboarding.complete()

  return (
    <Screen scroll={false}>
      <View style={styles.root}>
        <View style={styles.top}>
          <Pressable accessibilityRole="button" onPress={finish} hitSlop={12} style={styles.skip}>
            <Text tone="primary" style={{ fontWeight: '600' }}>
              Atla
            </Text>
          </Pressable>
        </View>
        <View style={styles.body} accessibilityLiveRegion="polite">
          <View style={[styles.art, { backgroundColor: c.muted }]}>
            <SymbolView name={slide.icon} size={72} tintColor={c.primary} />
          </View>
          <Text variant="heading" style={styles.center} accessibilityRole="header">
            {slide.title}
          </Text>
          <Text variant="lead" tone="muted" style={styles.center}>
            {slide.body}
          </Text>
        </View>
        <View style={styles.dots} accessibilityLabel={`${i + 1}. ekran, toplam ${slides.length}`}>
          {slides.map((_, n) => (
            <View key={n} style={[styles.dot, { backgroundColor: n === i ? c.primary : c.border }]} />
          ))}
        </View>
        <Button label={last ? 'Başla' : 'Devam'} onPress={() => (last ? finish() : setI(i + 1))} />
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: space[5], gap: space[5] },
  top: { alignItems: 'flex-end' },
  skip: { minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: space[2] },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[4] },
  art: { width: 160, height: 160, borderRadius: radius.xl * 2, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: space[2] },
  dot: { width: 8, height: 8, borderRadius: 4 },
})
