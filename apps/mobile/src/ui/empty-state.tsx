import { StyleSheet, View } from 'react-native'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { space, useTheme } from '@/theme/tokens'
import { Text } from './text'

export function EmptyState({ icon, title, description }: { icon: SymbolViewProps['name']; title: string; description: string }) {
  const { c } = useTheme()
  return (
    <View style={styles.wrap} accessible accessibilityLabel={`${title}. ${description}`}>
      <SymbolView name={icon} size={40} tintColor={c.mutedForeground} />
      <Text variant="title" style={styles.center}>
        {title}
      </Text>
      <Text tone="muted" style={styles.center}>
        {description}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[3], padding: space[6] },
  center: { textAlign: 'center' },
})
