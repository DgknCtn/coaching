import { StyleSheet, View } from 'react-native'
import { space } from '@/theme/tokens'
import { t } from '@/i18n'
import { Button } from './button'
import { Icon } from './icon'
import { Text } from './text'

/** Hata durumu + yeniden dene. Teknik ayrıntı gösterilmez. */
export function ErrorState({ title = 'Yüklenemedi', message, onRetry }: { title?: string; message?: string; onRetry?: () => void }) {
  return (
    <View style={styles.wrap} accessibilityRole="alert">
      <Icon name={{ ios: 'exclamationmark.triangle', android: 'warning' }} size={36} color="warning" />
      <Text variant="title" style={styles.center}>
        {title}
      </Text>
      <Text tone="muted" style={styles.center}>
        {message ?? 'Bağlantını kontrol edip tekrar dene.'}
      </Text>
      {onRetry ? <Button label={t('common.retry')} variant="secondary" onPress={onRetry} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', gap: space[3], padding: space[6] },
  center: { textAlign: 'center' },
})
