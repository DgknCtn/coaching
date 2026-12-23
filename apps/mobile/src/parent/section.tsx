import type { ReactNode } from 'react'
import { StyleSheet } from 'react-native'
import { space } from '@/theme/tokens'
import { Card } from '@/ui/card'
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
  return (
    <Card style={styles.card}>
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
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { padding: space[4], gap: space[2] },
})
