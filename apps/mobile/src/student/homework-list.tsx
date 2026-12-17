import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import {
  batchStateLabel,
  deriveTestState,
  sortHomeworkItems,
  testStateLabel,
  type HomeworkBatchState,
} from '@iz/shared/homework-status'
import { formatDateTr } from '@iz/shared/format'
import type { StudentBatch, StudentHomeworkItem } from '@iz/shared/loaders/student-homework'
import { MIN_TOUCH, radius, space, useTheme, type Palette } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Text } from '@/ui/text'
import { useRevertItem, useSubmitBatch, useSubmitItem } from './homework-queries'
import { usePendingWorkIds } from './outbox-sync'
import { useStudent } from './use-student'

// Web'in öğrenci ödev listesiyle (apps/web/app/(dashboard)/student/
// homework-list.tsx) AYNI kurallar: kalem durumu deriveTestState; onaylanan
// kalemde düğme yok, rozet var (R7-06.04); onay bekleyende "Geri al";
// iade edilende öğretmenin notu ve "Yeniden gönder".

const STATE_TONE: Record<string, keyof Palette> = {
  overdue: 'destructive',
  returned: 'warning',
  assigned: 'warning',
  pending_approval: 'primary',
  completed: 'success',
}

function Chip({ label, tone }: { label: string; tone: keyof Palette }) {
  const { c } = useTheme()
  return (
    <View style={[styles.chip, { borderColor: c[tone] }]}>
      <Text variant="caption" style={{ color: c[tone], fontWeight: '600' }}>
        {label}
      </Text>
    </View>
  )
}

function ItemRow({ item, dueDate, queued }: { item: StudentHomeworkItem; dueDate: string | null; queued: boolean }) {
  const { c } = useTheme()
  const submit = useSubmitItem()
  const revert = useRevertItem()
  const state = deriveTestState({
    itemStatus: item.status as 'pending' | 'pending_approval' | 'completed' | 'cancelled',
    dueDate,
    rejectedAt: item.rejected_at,
  })
  const isApproved = state === 'completed'
  const canWithdraw = state === 'pending_approval'
  const isReturned = state === 'returned'
  const busy = submit.isPending || revert.isPending
  const title = item.book_tests?.title ?? item.book_sections?.title ?? 'Çalışma'
  // Çevrimdışı kuyrukta: teslim edilmiş görünür, gönderilene kadar dokunulmaz.
  const waiting = queued && state !== 'completed' && state !== 'pending_approval'

  return (
    <View style={[styles.item, { borderColor: c.border }]}>
      <View style={styles.flex}>
        <Text style={(isApproved || canWithdraw || waiting) && { color: c.mutedForeground, textDecorationLine: 'line-through' }}>
          {title}
        </Text>
        <Text variant="caption" tone="muted" numberOfLines={1}>
          {[item.books?.title, item.book_sections?.title].filter(Boolean).join(' · ')}
        </Text>
        {canWithdraw || isReturned ? (
          <Chip label={testStateLabel(state, 'student')} tone={STATE_TONE[state] ?? 'mutedForeground'} />
        ) : null}
        {isReturned && item.teacher_note ? (
          <View style={[styles.note, { backgroundColor: c.muted }]}>
            <Text variant="small">{item.teacher_note}</Text>
          </View>
        ) : null}
      </View>
      {isApproved ? (
        <Chip label={testStateLabel('completed', 'student')} tone="success" />
      ) : waiting ? (
        <Chip label="İnternet gelince gönderilecek" tone="mutedForeground" />
      ) : (
        <View style={styles.action}>
          <Button
            label={canWithdraw ? 'Geri al' : isReturned ? 'Yeniden gönder' : 'Onaya gönder'}
            variant={canWithdraw ? 'secondary' : 'primary'}
            loading={busy}
            onPress={() => (canWithdraw ? revert.mutate(item.id) : submit.mutate({ id: item.id, label: title }))}
          />
        </View>
      )}
    </View>
  )
}

export function BatchCard({ batch, state }: { batch: StudentBatch; state: HomeworkBatchState }) {
  const { c } = useTheme()
  const submitAll = useSubmitBatch()
  const pendingIds = usePendingWorkIds(useStudent().data?.studentId)
  const items = sortHomeworkItems(
    (batch.homework_items ?? [])
      .filter(i => i.status !== 'cancelled')
      .map(i => ({ ...i, sectionOrderIndex: i.book_sections?.order_index, unitOrderIndex: i.book_tests?.order_index ?? i.book_tests?.page_start }))
  )
  const pendingItems = items.filter(i => i.status === 'pending' && !pendingIds.has(i.id))
  const pendingCount = pendingItems.length

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <View style={styles.cardHead}>
        <View style={styles.flex}>
          <Text variant="lead" style={{ fontWeight: '600' }}>
            {batch.title}
          </Text>
          {batch.due_date ? (
            <Text variant="small" tone="muted">
              Teslim: {formatDateTr(batch.due_date)}
            </Text>
          ) : null}
        </View>
        <Chip label={batchStateLabel(state, 'student')} tone={STATE_TONE[state] ?? 'mutedForeground'} />
      </View>
      {batch.description ? <Text variant="small" tone="muted">{batch.description}</Text> : null}
      {items.map(i => (
        <ItemRow key={i.id} item={i} dueDate={batch.due_date} queued={pendingIds.has(i.id)} />
      ))}
      {pendingCount > 1 ? (
        <Button
          label={`Kalan ${pendingCount} çalışmayı onaya gönder`}
          variant="secondary"
          loading={submitAll.isPending}
          onPress={() => submitAll.mutate({ id: batch.id, itemIds: pendingItems.map(i => i.id), label: batch.title })}
        />
      ) : null}
    </View>
  )
}

export function PastDebt({ children, count }: { children: React.ReactNode; count: number }) {
  const [open, setOpen] = useState(false)
  const { c } = useTheme()
  return (
    <View style={styles.block}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(o => !o)}
        style={[styles.pastHead, { borderColor: c.border }]}
      >
        <Text style={{ fontWeight: '600', flexShrink: 1 }}>Geçmiş haftalardan kalanlar</Text>
        <Text tone="muted">
          {count} açık {open ? '▲' : '▼'}
        </Text>
      </Pressable>
      {open ? children : null}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: space[1] },
  block: { gap: space[3] },
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[3] },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3] },
  item: { flexDirection: 'row', alignItems: 'center', gap: space[3], borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space[3] },
  action: { minWidth: 120 },
  chip: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 999, paddingHorizontal: space[2], paddingVertical: 2, marginTop: space[1] },
  note: { borderRadius: radius.md, padding: space[2], marginTop: space[1] },
  pastHead: { minHeight: MIN_TOUCH, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[3], borderTopWidth: 1, paddingTop: space[3] },
})
