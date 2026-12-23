import { StyleSheet, View } from 'react-native'
import * as WebBrowser from 'expo-web-browser'
import type { SymbolViewProps } from 'expo-symbols'
import { SITE_URL } from '@/lib/env'
import { space } from '@/theme/tokens'
import { Icon } from '@/ui/icon'
import { ListRow } from '@/ui/list-row'
import { Text } from '@/ui/text'
import { t } from '@/i18n'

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
  return (
    <ListRow
      role="link"
      title={title}
      subtitle={body}
      leading={<Icon name={icon} size={24} color="primary" />}
      arrow="out"
      accessibilityLabel={`${title}. ${body}. ${t('webOnly.a11ySuffix')}`}
      accessibilityHint={t('webOnly.a11yHint')}
      onPress={() => void openWebPanel(path)}
    />
  )
}

/** Grup başlığı ve kısa açıklama: neden burada değil de web'de. */
export function WebOnlyHeader() {
  return (
    <View style={styles.header}>
      <Text variant="small" tone="muted" style={styles.label} accessibilityRole="header">
        {t('webOnly.header')}
      </Text>
      <Text variant="small" tone="muted">
        {t('webOnly.body')}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  header: { gap: 2, marginTop: space[3], paddingHorizontal: space[1] },
  label: { fontWeight: '600' },
})
