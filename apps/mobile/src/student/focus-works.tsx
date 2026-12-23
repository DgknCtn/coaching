import { StyleSheet, View } from 'react-native'
import { formatFocusMinutes } from '@iz/shared/focus'
import { space } from '@/theme/tokens'
import { Text } from '@/ui/text'

export function FocusWorks({ works }: { works: { title: string; minutes: number }[] }) {
  return works.slice(0, 5).map(w => (
    <View key={w.title} style={styles.row}>
      <Text variant="small" style={styles.flex} numberOfLines={1}>
        {w.title}
      </Text>
      <Text variant="small" tone="muted" style={styles.clock}>
        {formatFocusMinutes(w.minutes)}
      </Text>
    </View>
  ))
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  flex: { flex: 1 },
  clock: { fontVariant: ['tabular-nums'] },
})
