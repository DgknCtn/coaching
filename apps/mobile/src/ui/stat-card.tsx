import { StyleSheet, View } from 'react-native'
import { space } from '@/theme/tokens'
import { Card } from './card'
import { Text } from './text'

/** Tek sayı + etiket (+ isteğe bağlı değişim). Rakamlar tabular. */
export function StatCard({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'success' | 'destructive' }) {
  return (
    <Card style={styles.card} accessible accessibilityLabel={`${label}: ${value}${hint ? `, ${hint}` : ''}`}>
      <Text variant="small" tone="muted" numberOfLines={1}>
        {label}
      </Text>
      <Text variant="heading" style={{ fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {hint ? (
        <Text variant="caption" tone={tone ?? 'muted'}>
          {hint}
        </Text>
      ) : null}
    </Card>
  )
}

/** İki ya da üç StatCard yan yana. */
export function StatRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.row}>{children}</View>
}

const styles = StyleSheet.create({
  card: { flex: 1, gap: space[1] },
  row: { flexDirection: 'row', gap: space[3] },
})
