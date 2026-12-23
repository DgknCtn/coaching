import { StyleSheet, View } from 'react-native'
import { space } from '@/theme/tokens'
import { Button } from './button'
import { Icon, type IconName } from './icon'
import { Text } from './text'

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: IconName
  title: string
  description: string
  /** Boş durumdan çıkış eylemi (§4.5): "Öğrenci ekle" gibi. */
  action?: { label: string; onPress: () => void }
}) {
  return (
    <View style={styles.wrap}>
      <View style={styles.inner} accessible accessibilityLabel={`${title}. ${description}`}>
        <Icon name={icon} size={40} color="mutedForeground" />
        <Text variant="title" style={styles.center}>
          {title}
        </Text>
        <Text tone="muted" style={styles.center}>
          {description}
        </Text>
      </View>
      {action ? <Button label={action.label} onPress={action.onPress} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[3], padding: space[6] },
  inner: { alignItems: 'center', gap: space[3] },
  center: { textAlign: 'center' },
})
