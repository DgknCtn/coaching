import { useState } from 'react'
import { Linking, Pressable, StyleSheet, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'

import { bookLevelLabel } from '@iz/shared/book-taxonomy'
import { collectVideoResources, watchedKeys } from '@iz/shared/book-videos'
import { counterLabel, testStateLabel } from '@iz/shared/homework-status'
import { unitLabel } from '@iz/shared/unit-labels'
import { useBookMap, useMarkVideo } from '@/student/books-queries'
import { MIN_TOUCH, radius, space, useTheme, type Palette } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { EmptyState } from '@/ui/empty-state'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'

// KİTAP HARİTAM — salt okunur (web /student/books/[bookId]). Web'in dar ekran
// kararıyla aynı: tam matris yerine bölüm bazlı özet; bölüm açılınca testler.
const TONE: Partial<Record<string, keyof Palette>> = {
  completed: 'success',
  pending_approval: 'primary',
  overdue: 'destructive',
  returned: 'warning',
  assigned: 'warning',
}

export default function BookMap() {
  const { c } = useTheme()
  const { id } = useLocalSearchParams<{ id: string }>()
  const q = useBookMap(id)
  const mark = useMarkVideo()
  const [open, setOpen] = useState<string | null>(null)

  const back = (
    <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12}>
      <Text tone="primary">‹ Kitaplarım</Text>
    </Pressable>
  )
  if (q.isPending) return <Screen>{back}<Text tone="muted">Yükleniyor…</Text></Screen>
  if (!q.data) {
    return (
      <Screen>
        {back}
        <EmptyState icon={{ ios: 'book.closed', android: 'menu_book' }} title="Kitap bulunamadı" description="Bu kitap sana atanmamış olabilir." />
        <Button label="Tekrar dene" variant="secondary" onPress={() => void q.refetch()} />
      </Screen>
    )
  }
  const { book, watchRows } = q.data
  const counts = { completed: 0, assigned: 0, pending: 0, overdue: 0 }
  for (const s of book.sections)
    for (const t of s.tests) {
      if (t.state === 'completed') counts.completed++
      else if (t.state === 'pending_approval') counts.pending++
      else if (t.state === 'overdue') counts.overdue++
      else if (t.state === 'assigned' || t.state === 'returned') counts.assigned++
    }
  const level = bookLevelLabel(book.levelExam, book.examType)
  const videos = collectVideoResources(book, watchedKeys(watchRows))

  return (
    <Screen>
      {back}
      <Text variant="heading" accessibilityRole="header">
        {book.title}
      </Text>
      <Text tone="muted">{[book.subject, book.publisher, level].filter(Boolean).join(' · ')}</Text>

      <View style={styles.metrics}>
        {[
          [`Toplam ${unitLabel(book.trackingMode)}`, book.totalTests],
          [counterLabel('completed', 'student'), counts.completed],
          ['Yapılacak', counts.assigned],
          [counterLabel('pendingApproval', 'student'), counts.pending],
          [counterLabel('overdue', 'student'), counts.overdue],
          ['Kalan', Math.max(0, book.totalTests - counts.completed)],
        ].map(([label, value]) => (
          <View key={String(label)} style={[styles.metric, { backgroundColor: c.card, borderColor: c.border }]}>
            <Text variant="title" style={{ fontVariant: ['tabular-nums'] }}>
              {value}
            </Text>
            <Text variant="caption" tone="muted">
              {label}
            </Text>
          </View>
        ))}
      </View>

      {videos.length ? (
        <View style={styles.block}>
          <Text style={{ fontWeight: '600' }}>Konu anlatım videoları</Text>
          {videos.map(v => (
            <View key={v.sectionId ?? 'book'} style={[styles.row, { borderColor: c.border }]}>
              <Pressable accessibilityRole="link" style={styles.flex} onPress={() => void Linking.openURL(v.url)}>
                <Text tone="primary">{v.label}</Text>
                <Text variant="caption" tone="muted">
                  {v.watched ? 'İzlendi' : 'Henüz izlenmedi'}
                </Text>
              </Pressable>
              {!v.watched ? (
                <Button label="İzledim" variant="secondary" loading={mark.isPending} onPress={() => mark.mutate({ assignmentId: book.assignmentId, sectionId: v.sectionId })} />
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      <Text style={{ fontWeight: '600' }}>Bölümler</Text>
      {book.sections.map(s => {
        const expanded = open === s.id
        return (
          <View key={s.id} style={[styles.section, { borderColor: c.border, backgroundColor: c.card }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              onPress={() => setOpen(expanded ? null : s.id)}
              style={styles.sectionHead}
            >
              <Text style={styles.flex} numberOfLines={2}>
                {s.title}
              </Text>
              <Text tone="muted" style={{ fontVariant: ['tabular-nums'] }}>
                {s.completedCount} / {s.tests.length} {expanded ? '▲' : '▼'}
              </Text>
            </Pressable>
            {expanded
              ? s.tests.map(t => (
                  <View key={t.id} style={styles.test}>
                    <Text variant="small" style={styles.flex}>
                      {t.title}
                    </Text>
                    <Text variant="caption" style={{ color: c[TONE[t.state] ?? 'mutedForeground'], fontWeight: '600' }}>
                      {testStateLabel(t.state, 'student')}
                    </Text>
                  </View>
                ))
              : null}
          </View>
        )
      })}
    </Screen>
  )
}

const styles = StyleSheet.create({
  block: { gap: space[2] },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  metric: { flexBasis: '31%', flexGrow: 1, borderWidth: 1, borderRadius: radius.lg, padding: space[3], gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space[2] },
  flex: { flex: 1 },
  section: { borderWidth: 1, borderRadius: radius.lg, paddingHorizontal: space[3] },
  sectionHead: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  test: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingVertical: space[2], borderTopWidth: StyleSheet.hairlineWidth },
})
