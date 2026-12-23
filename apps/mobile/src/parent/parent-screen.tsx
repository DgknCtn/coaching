import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'

import { space } from '@/theme/tokens'
import { EmptyState } from '@/ui/empty-state'
import { PullToRefresh } from '@/ui/pull-to-refresh'
import { ScreenRoot, ScreenScroll } from '@/ui/screen'
import { Text } from '@/ui/text'
import { ChildPicker } from './child-picker'
import { useLinkedStudents, useSelectedChild, type LinkedStudent } from './queries'

// Veli sekmelerinin ortak kabı: başlık, çocuk seçimi, çekip yenileme ve
// "bağlı öğrenci yok" durumu.
export function ParentScreen({
  title,
  children,
}: {
  title: string
  children: (child: LinkedStudent) => ReactNode
}) {
  const qc = useQueryClient()
  const links = useLinkedStudents()
  const child = useSelectedChild(links.data)
  return (
    <ScreenRoot>
      <ScreenScroll
        contentContainerStyle={styles.content}
        refreshControl={<PullToRefresh onRefresh={() => qc.invalidateQueries({ queryKey: ['parent'] })} />}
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
            <ChildPicker items={links.data ?? []} selected={child} />
            {/* Birden çok çocukta ad zaten seçimde yazar. */}
            {links.data?.length === 1 ? <Text variant="title">{child.full_name}</Text> : null}
            {[child.exam_type, child.grade_level].filter(Boolean).length ? (
              <Text variant="small" tone="muted">
                {[child.exam_type, child.grade_level].filter(Boolean).join(' · ')}
              </Text>
            ) : null}
            {children(child)}
          </View>
        )}
      </ScreenScroll>
    </ScreenRoot>
  )
}

const styles = StyleSheet.create({
  content: { padding: space[5], gap: space[4] },
  block: { gap: space[3] },
})
