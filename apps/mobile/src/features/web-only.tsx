import { Pressable, StyleSheet, View } from 'react-native'
import * as WebBrowser from 'expo-web-browser'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { SITE_URL } from '@/lib/env'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Text } from '@/ui/text'

// "BU İŞLEM WEB PANELİNDE" (F5 → v1.1, 14.12.2026).
//
// Ağır editörler (kitap yapısı ve eşleme, müfredat şablonları, hedefler,
// zaman tüneli, dışa aktarma) mobil v1'de yok. Bulunamaz bir ekran yerine
// açıkça "web panelinde" denir ve sayfa uygulama içi tarayıcıda açılır.
// Satış, fiyat, abonelik dili YOK (Apple 3.1.1): bu öğretmenin kendi
// çalışma alanının web paneli, normal bir bağlantı.

/** Web panelindeki yolu uygulama içi tarayıcıda açar (oturum web'de ayrıdır). */
export function openWebPanel(path: string): Promise<unknown> {
  return WebBrowser.openBrowserAsync(`${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`)
}

export function WebOnlyLink({
  title,
  body,
  path,
  icon,
}: {
  title: string
  body: string
  path: string
  icon: SymbolViewProps['name']
}) {
  const { c } = useTheme()
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${title}. ${body}. Web panelinde açılır.`}
      accessibilityHint="Uygulama içi tarayıcıda açılır"
      onPress={() => void openWebPanel(path)}
      style={({ pressed }) => [styles.item, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.85 : 1 }]}
    >
      <SymbolView name={icon} size={24} tintColor={c.primary} />
      <View style={styles.flex}>
        <Text style={{ fontWeight: '600' }}>{title}</Text>
        <Text variant="small" tone="muted">
          {body}
        </Text>
      </View>
      <Text tone="muted" accessibilityElementsHidden importantForAccessibility="no">
        ↗
      </Text>
    </Pressable>
  )
}

/** Grup başlığı ve kısa açıklama: neden burada değil de web'de. */
export function WebOnlyHeader() {
  return (
    <View style={styles.header}>
      <Text variant="small" tone="muted" style={styles.label} accessibilityRole="header">
        WEB PANELİNDE
      </Text>
      <Text variant="small" tone="muted">
        Bu düzenlemeler şimdilik web panelinde yapılır; dokununca uygulama içinde açılır.
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  item: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: space[3], borderWidth: 1, borderRadius: radius.xl, padding: space[4] },
  flex: { flex: 1, gap: 2 },
  header: { gap: 2, marginTop: space[3] },
  label: { fontWeight: '600', letterSpacing: 0.5 },
})
