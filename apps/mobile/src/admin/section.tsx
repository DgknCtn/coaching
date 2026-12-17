import type { ReactNode } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { radius, space, useTheme } from '@/theme/tokens'
import { BackLink } from '@/ui/back-link'
import { Text } from '@/ui/text'

// Yönetim alt ekranlarının ortak iskeleti: geri, başlık, çekip yenile.
export function AdminScreen({ title, refreshing, onRefresh, children }: { title: string; refreshing: boolean; onRefresh: () => void; children: ReactNode }) {
  const { c } = useTheme()
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.background }]} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} tintColor={c.primary} onRefresh={onRefresh} />}>
        <BackLink label="Daha" />
        <Text variant="heading" accessibilityRole="header">
          {title}
        </Text>
        {children}
      </ScrollView>
    </SafeAreaView>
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
  root: { flex: 1 },
  content: { padding: space[5], gap: space[3] },
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[1] },
  section: { fontWeight: '600', marginTop: space[2] },
})
