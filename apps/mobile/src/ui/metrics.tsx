import { StyleSheet, View } from 'react-native'
import { space } from '@/theme/tokens'
import { useLargeText } from './action-row'
import { Text } from './text'

/** Sayaçlar: üç sütun; büyük yazıda satır satır, etiket solda sayı sağda. */
export function Metrics({ items }: { items: { label: string; value: number | string }[] }) {
  const large = useLargeText()
  return (
    // `key`: yazı boyu uygulama açıkken değişince Yoga eski genişlikleri tutuyor.
    <View key={String(large)} style={styles.grid}>
      {items.map(({ label, value }) => (
        <View key={label} accessible accessibilityLabel={`${label}: ${value}`} style={large ? styles.line : styles.cell}>
          <Text variant="title" style={{ fontVariant: ['tabular-nums'] }}>
            {value}
          </Text>
          <Text variant="caption" tone="muted" style={large && styles.shrink}>
            {label}
          </Text>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space[3] },
  cell: { flexBasis: '30%', flexGrow: 1, gap: 2, paddingRight: space[2] },
  line: { flexBasis: '100%', flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', gap: space[3] },
  shrink: { flexShrink: 1 },
})
