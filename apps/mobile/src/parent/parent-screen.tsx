import type { ReactNode } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { space, useTheme } from '@/theme/tokens'
import { EmptyState } from '@/ui/empty-state'
import { Text } from '@/ui/text'
import { ChildPicker } from './child-picker'
import { useLinkedStudents, useSelectedChild, type LinkedStudent } from './queries'

// Veli sekmelerinin ortak kabı: başlık, çocuk seçimi, çekip yenileme ve
// "bağlı öğrenci yok" durumu.
export function ParentScreen({
  title,
  onRefresh,
  refreshing = false,
  children,
}: {
  title: string
  onRefresh?: () => void
  refreshing?: boolean
  children: (child: LinkedStudent) => ReactNode
}) {
  const { c } = useTheme()
  const links = useLinkedStudents()
  const child = useSelectedChild(links.data)
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.background }]} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing || links.isRefetching}
            tintColor={c.primary}
            onRefresh={() => {
              void links.refetch()
              onRefresh?.()
            }}
          />
        }
      >
        <Text variant="heading" accessibilityRole="header">
          {title}
        </Text>
        {links.isPending ? (
          <Text tone="muted">Yükleniyor…</Text>
        ) : !child ? (
          <EmptyState icon={{ ios: 'person.2', android: 'group' }} title="Bağlı öğrenci yok" description="Öğretmeniniz sizi öğrenciye bağlayınca burada görünür." />
        ) : (
          <View style={styles.block}>
            <ChildPicker children={links.data ?? []} selected={child} />
            <Text variant="title">{child.full_name}</Text>
            {[child.exam_type, child.grade_level].filter(Boolean).length ? (
              <Text variant="small" tone="muted">
                {[child.exam_type, child.grade_level].filter(Boolean).join(' · ')}
              </Text>
            ) : null}
            {children(child)}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space[5], gap: space[4], flexGrow: 1 },
  block: { gap: space[3] },
})
