import { useState } from 'react'
import { Linking, Pressable, StyleSheet, View } from 'react-native'

import type { BookMapBook } from '@iz/shared/book-map'
import { bookLevelLabel } from '@iz/shared/book-taxonomy'
import { collectVideoResources, watchedKeys } from '@iz/shared/book-videos'
import { counterLabel, testStateLabel, type StatusAudience } from '@iz/shared/homework-status'
import { unitLabel } from '@iz/shared/unit-labels'
import { MIN_TOUCH, space, useTheme, type Palette } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { Arrow } from '@/ui/icon'
import { ListGroup } from '@/ui/list-group'
import { Metrics } from '@/ui/metrics'
import { Text } from '@/ui/text'

// KİTAP HARİTASI GÖRÜNÜMÜ — öğrenci ve veli için ortak, salt okunur. Web'in
// dar ekran kararıyla aynı: tam matris yerine bölüm özeti, açılınca testler.
// Etiketler okuyana göre (öğrenci "Yapılacak", veli "Yapılmayı bekleyen").
const TONE: Partial<Record<string, keyof Palette>> = {
  completed: 'success',
  pending_approval: 'primary',
  overdue: 'destructive',
  returned: 'warning',
  assigned: 'warning',
}

export function BookMapView({
  book,
  watchRows,
  audience,
  onMarkVideo,
  marking = false,
}: {
  book: BookMapBook
  watchRows: { section_id: string | null }[]
  audience: StatusAudience
  /** Yalnız öğrenci işaretler (öğretmen onayı gerekmez, R4 §6). */
  onMarkVideo?: (sectionId: string | null) => void
  marking?: boolean
}) {
  const { c } = useTheme()
  const [open, setOpen] = useState<string | null>(null)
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
    <>
      <Text variant="heading" accessibilityRole="header">
        {book.title}
      </Text>
      <Text tone="muted">{[book.subject, book.publisher, level].filter(Boolean).join(' · ')}</Text>

      <Card>
        <Metrics
          items={[
            { label: `Toplam ${unitLabel(book.trackingMode)}`, value: book.totalTests },
            { label: counterLabel('completed', audience), value: counts.completed },
            { label: audience === 'parent' ? 'Yapılmayı bekleyen' : 'Yapılacak', value: counts.assigned },
            { label: counterLabel('pendingApproval', audience), value: counts.pending },
            { label: counterLabel('overdue', audience), value: counts.overdue },
            { label: 'Kalan', value: Math.max(0, book.totalTests - counts.completed) },
          ]}
        />
      </Card>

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
              {!v.watched && onMarkVideo ? (
                <Button label="İzledim" variant="secondary" loading={marking} onPress={() => onMarkVideo(v.sectionId)} />
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      <Text style={{ fontWeight: '600' }}>Bölümler</Text>
      <ListGroup>
        {book.sections.map(s => {
          const expanded = open === s.id
          return (
            <View key={s.id}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setOpen(expanded ? null : s.id)} style={styles.sectionHead}>
                <Text style={styles.flex} numberOfLines={2}>
                  {s.title}
                </Text>
                <Text tone="muted" style={{ fontVariant: ['tabular-nums'] }}>
                  {s.completedCount}/{s.tests.length}
                </Text>
                <Arrow to={expanded ? 'up' : 'down'} />
              </Pressable>
              {expanded ? (
                <View style={styles.tests}>
                  {s.tests.map(t => (
                    <View key={t.id} style={styles.test}>
                      <Text variant="small" style={styles.flex}>
                        {t.title}
                      </Text>
                      <Text variant="caption" style={{ color: c[TONE[t.state] ?? 'mutedForeground'], fontWeight: '600' }}>
                        {testStateLabel(t.state, audience)}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          )
        })}
      </ListGroup>
    </>
  )
}

const styles = StyleSheet.create({
  block: { gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space[2] },
  flex: { flex: 1 },
  sectionHead: { minHeight: MIN_TOUCH + 4, flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[4], paddingVertical: space[2] },
  tests: { paddingHorizontal: space[4], paddingBottom: space[3], gap: space[2] },
  test: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 28 },
})
