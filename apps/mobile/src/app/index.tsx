import { StyleSheet, Text, useColorScheme, View } from 'react-native'

import { APP_TIME_ZONE, todayDateString } from '@iz/shared/homework-status'
import { colors } from '@/theme/tokens'

// F0 İSKELETİ. Amaç: Expo SDK 58 uygulamasının monorepo'da açıldığını ve
// paylaşılan paketin (@iz/shared) telefonda çalıştığını göstermek. Giriş,
// rol sekmeleri ve onboarding F1'de.
export default function Home() {
  const c = colors[useColorScheme() === 'dark' ? 'dark' : 'light']
  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: c.primary }]}>
        İZ
      </Text>
      <Text style={[styles.body, { color: c.foreground }]}>Mobil uygulama hazırlanıyor.</Text>
      <Text style={[styles.meta, { color: c.muted }]}>
        Bugün ({APP_TIME_ZONE}): {todayDateString()}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  title: { fontSize: 34, fontWeight: '700' },
  body: { fontSize: 16 },
  meta: { fontSize: 13 },
})
