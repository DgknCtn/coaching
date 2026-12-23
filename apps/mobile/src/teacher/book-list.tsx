import { StyleSheet, View } from 'react-native'
import type { BookRow } from './plan-queries'
import { space } from '@/theme/tokens'
import { Card } from '@/ui/card'
import { Text } from '@/ui/text'

/** Kitap satırı: ad, ders, yayın, seviye. Sağ taraf çağıranın. */
export function BookLine({ b, right }: { b: BookRow; right?: React.ReactNode }) {
  return (
    <Card style={styles.card}>
      <View style={styles.flex}>
        <Text style={{ fontWeight: '600' }}>{b.title}</Text>
        <Text variant="caption" tone="muted">
          {[b.subject, b.publisher, b.level_exam].filter(Boolean).join(' · ') || '—'}
        </Text>
      </View>
      {right}
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: space[3], padding: space[3] },
  flex: { flex: 1, gap: 2 },
})
