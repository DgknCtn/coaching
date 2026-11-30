import { useState } from 'react'
import { Linking, Pressable, StyleSheet, View } from 'react-native'

import type { BookMapBook } from '@iz/shared/book-map'
import { bookLevelLabel } from '@iz/shared/book-taxonomy'
import { collectVideoResources, watchedKeys } from '@iz/shared/book-videos'
import { counterLabel, testStateLabel, type StatusAudience } from '@iz/shared/homework-status'
import { unitLabel } from '@iz/shared/unit-labels'
import { MIN_TOUCH, radius, space, useTheme, type Palette } from '@/theme/tokens'
import { Button } from '@/ui/button'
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

      <View style={styles.metrics}>
        {[
          [`Toplam ${unitLabel(book.trackingMode)}`, book.totalTests],
          [counterLabel('completed', audience), counts.completed],
          [audience === 'parent' ? 'Yapılmayı bekleyen' : 'Yapılacak', counts.assigned],
          [counterLabel('pendingApproval', audience), counts.pending],
          [counterLabel('overdue', audience), counts.overdue],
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
              {!v.watched && onMarkVideo ? (
                <Button label="İzledim" variant="secondary" loading={marking} onPress={() => onMarkVideo(v.sectionId)} />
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
                      {testStateLabel(t.state, audience)}
                    </Text>
                  </View>
                ))
              : null}
          </View>
        )
      })}
    </>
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
