import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { SymbolView } from 'expo-symbols'

import { SLIDES } from '@/features/onboarding-copy'
import { onboarding, useOnboardingRole } from '@/lib/onboarding'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'

// Rolüne özel tanıtım: mağazadan indiren kişi uygulamanın ne işe yaradığını
// ve neler yapabileceğini girişten önce görür. "Atla" her ekranda, "Geri"
// ilk ekran dışında. Bitince bir daha gösterilmez. Satış/fiyat yok
// (apps/web/tests/mobile-store-copy.test.ts).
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
          {i > 0 ? (
            <Pressable accessibilityRole="button" onPress={() => setI(i - 1)} hitSlop={12} style={styles.topBtn}>
              <Text tone="primary" style={{ fontWeight: '600' }}>
                ‹ Geri
              </Text>
            </Pressable>
          ) : (
            <View />
          )}
          <Pressable accessibilityRole="button" onPress={finish} hitSlop={12} style={styles.topBtn}>
            <Text tone="primary" style={{ fontWeight: '600' }}>
              Atla
            </Text>
          </Pressable>
        </View>
        {/* Büyük yazıda içerik sığmazsa kaydırılır; düğmeler hep görünür. */}
        <ScrollView key={i} contentContainerStyle={styles.body} accessibilityLiveRegion="polite">
          <View style={[styles.art, { backgroundColor: c.muted }]}>
            <SymbolView name={slide.icon} size={64} tintColor={c.primary} />
          </View>
          <Text variant="heading" style={styles.center} accessibilityRole="header">
            {slide.title}
          </Text>
          <Text variant="lead" tone="muted" style={styles.center}>
            {slide.body}
          </Text>
          {slide.points?.length ? (
            <View style={[styles.points, { backgroundColor: c.card, borderColor: c.border }]}>
              {slide.points.map(p => (
                <View key={p} style={styles.point}>
                  <SymbolView name={{ ios: 'checkmark', android: 'check' }} size={16} tintColor={c.primary} />
                  <Text style={styles.flex}>{p}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>
        <View style={styles.dots} accessibilityLabel={`${i + 1}. ekran, toplam ${slides.length}`}>
          {slides.map((_, n) => (
            <View key={n} style={[styles.dot, { backgroundColor: n === i ? c.primary : c.border }]} />
          ))}
        </View>
        <Button label={last ? 'Girişe geç' : 'Devam'} onPress={() => (last ? finish() : setI(i + 1))} />
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: space[5], gap: space[4] },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  topBtn: { minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: space[2] },
  body: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: space[4], paddingVertical: space[2] },
  art: { width: 132, height: 132, borderRadius: radius.xl * 2, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  points: { alignSelf: 'stretch', gap: space[3], padding: space[4], borderWidth: 1, borderRadius: radius.xl },
  point: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  flex: { flex: 1 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: space[2] },
  dot: { width: 8, height: 8, borderRadius: 4 },
})
