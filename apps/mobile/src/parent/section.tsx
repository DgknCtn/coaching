import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { radius, space, useTheme } from '@/theme/tokens'
import { Text } from '@/ui/text'

// Veli paneli bölümü. `unavailable`: o bölümün sorgusu düştü — web ile
// aynı ilke, "veri yok" değil "şu an alınamadı" denir.
export function ParentSection({
  title,
  description,
  unavailable = false,
  children,
}: {
  title: string
  description?: string
  unavailable?: boolean
  children?: ReactNode
}) {
  const { c } = useTheme()
  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={{ fontWeight: '600' }} accessibilityRole="header">
        {title}
      </Text>
      {description ? <Text variant="small" tone="muted">{description}</Text> : null}
      {unavailable ? (
        <Text variant="small" tone="muted">
          Bu bölüm şu an alınamadı. Aşağı çekerek yenileyin.
        </Text>
      ) : (
        children
      )}
    </View>
  )
}

export function Metric({ label, value }: { label: string; value: number | string }) {
  const { c } = useTheme()
  return (
    <View style={[styles.metric, { borderColor: c.border }]}>
      <Text variant="title" style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </Text>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
    </View>
  )
}

export const metricRow = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: space[2] }

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[2] },
  metric: { flexBasis: '30%', flexGrow: 1, borderWidth: 1, borderRadius: radius.lg, padding: space[2], gap: 2 },
})
