import type { ReactNode } from 'react'
import { StyleSheet } from 'react-native'
import { space } from '@/theme/tokens'
import { Card } from '@/ui/card'
import { PullToRefresh } from '@/ui/pull-to-refresh'
import { ScreenRoot, ScreenScroll } from '@/ui/screen'
import { Text } from '@/ui/text'

// Yönetim alt ekranlarının ortak iskeleti: kaydırma ve çekip yenileme.
export function AdminScreen({ onRefresh, children }: { onRefresh: () => Promise<unknown>; children: ReactNode }) {
  return (
    <ScreenRoot>
      <ScreenScroll contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={<PullToRefresh onRefresh={onRefresh} />}>
        {children}
      </ScreenScroll>
    </ScreenRoot>
  )
}

export function AdminCard({ children, danger }: { children: ReactNode; danger?: boolean }) {
  return (
    <Card outline={danger ? 'destructive' : undefined} style={styles.card}>
      {children}
    </Card>
  )
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <Text style={styles.section}>{children}</Text>
}

const styles = StyleSheet.create({
  content: { padding: space[5], gap: space[3] },
  card: { padding: space[4], gap: space[1] },
  section: { fontWeight: '600', marginTop: space[2] },
})
