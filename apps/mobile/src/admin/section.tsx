import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { radius, space, useTheme } from '@/theme/tokens'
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
  const { c } = useTheme()
  return <View style={[styles.card, { backgroundColor: c.card, borderColor: danger ? c.destructive : c.border }]}>{children}</View>
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <Text style={styles.section}>{children}</Text>
}

const styles = StyleSheet.create({
  content: { padding: space[5], gap: space[3] },
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[1] },
  section: { fontWeight: '600', marginTop: space[2] },
})
