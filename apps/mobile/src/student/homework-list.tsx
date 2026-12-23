import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import * as Haptics from 'expo-haptics'

import { batchStateLabel, deriveBatchState, testStateLabel } from '@iz/shared/homework-status'
import { formatDateTr } from '@iz/shared/format'
import type { StudentBatch, StudentHomeworkItem } from '@iz/shared/loaders/student-homework'
import { formatUnitCount } from '@iz/shared/unit-labels'
import { describeItem, describeItems, pendingUpTo, workCards, type WorkCard } from '@iz/shared/work-cards'
import { upToLabel } from '@iz/shared/work-summary'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { useLargeText } from '@/ui/action-row'
import { Badge } from '@/ui/badge'
import { focusWork } from '@iz/shared/focus'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { Arrow, Icon } from '@/ui/icon'
import { Select } from '@/ui/select'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { WorkProgress } from '@/ui/work-progress'
import { FocusStart } from './focus'
import { useCompleteCard, useUndoCard } from './haftam-queries'
import { usePendingWorkIds } from './outbox-sync'
import { useStudent } from './use-student'

// ÖĞRENCİNİN ÖDEV KARTI (web-ux-plan O2, O3): ödev ve kitap başına tek kart.
// Kartın hesabı web ile ortak (@iz/shared/work-cards); teslim ve geri alma
// Haftam'dakiyle aynı işlem, çevrimdışı da çalışır.

const STATE_TONE = {
  overdue: 'destructive',
  returned: 'warning',
  assigned: 'neutral',
  pending_approval: 'info',
  completed: 'success',
} as const

export function BatchCard({ batch }: { batch: StudentBatch }) {
  const state = deriveBatchState({ dueDate: batch.due_date, items: batch.homework_items ?? [] })
  const queued = usePendingWorkIds(useStudent().data?.studentId)
  const large = useLargeText()

  return (
    <Card style={styles.card}>
      <View style={[styles.head, large && styles.headLarge]}>
        <View style={large ? undefined : styles.flex}>
          <Text variant="title">
            {batch.title}
          </Text>
          {batch.due_date ? (
            <Text variant="small" tone="muted">
              Teslim: {formatDateTr(batch.due_date)}
            </Text>
          ) : null}
        </View>
        <Badge label={batchStateLabel(state, 'student')} tone={STATE_TONE[state]} />
      </View>
      {batch.description ? <Text variant="small" tone="muted">{batch.description}</Text> : null}
      {workCards(batch, { queued }).map(card => (
        <WorkBlock key={card.key} card={card} />
      ))}
    </Card>
  )
}

function WorkBlock({ card }: { card: WorkCard<StudentHomeworkItem> }) {
  const { c } = useTheme()
  const complete = useCompleteCard()
  const undo = useUndoCard()
  const [open, setOpen] = useState(false)
  const [upTo, setUpTo] = useState('')

  const mode = card.trackingMode
  const busy = complete.isPending || undo.isPending
  const count = (n: number) => formatUnitCount(n, mode)
  const selection = upTo === '' ? [] : pendingUpTo(card, card.upTo === 'number' ? Number(upTo) : upTo)

  const finish = (items: StudentHomeworkItem[]) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    complete.mutate({ ids: items.map(i => i.id), label: describeItems(items, mode) })
    setUpTo('')
  }

  return (
    <View style={[styles.block, { borderColor: c.border }]}>
      <View style={styles.names}>
        <Text style={{ fontWeight: '600' }}>{card.what}</Text>
        <Text variant="small" tone="muted">
          {[card.bookTitle, card.remaining && `Kalan: ${card.remaining}`].filter(Boolean).join(' · ')}
        </Text>
      </View>

      <WorkProgress summary={card.summary} label={card.what} />
      {card.queued.length > 0 ? (
        <Text variant="small" style={{ fontWeight: '600' }}>{`${count(card.queued.length)} internet gelince gönderilecek`}</Text>
      ) : null}

      {/* Öğretmenin geri gönderdiği iş: "ret" değil "tekrar bak". */}
      {card.returned.map(r => (
        <View key={`${r.what}:${r.note}`} style={[styles.note, { backgroundColor: c.warningSubtle }]}>
          <Text variant="small" style={{ color: c.warningForeground, fontWeight: '600' }}>{`Tekrar bak: ${r.what}`}</Text>
          {r.note ? <Text variant="small" style={{ color: c.warningForeground }}>{r.note}</Text> : null}
        </View>
      ))}

      {card.pending.length > 0 ? (
        <Button
          label={card.pending.length > 1 ? 'Hepsini bitirdim' : 'Bitirdim'}
          loading={complete.isPending}
          disabled={busy}
          onPress={() => finish(card.pending)}
        />
      ) : null}

      {card.pending.length > 0 ? <FocusStart work={focusWork(card.bookTitle, [card.what])} /> : null}
      {card.upTo ? (
        <View style={styles.names}>
          <View style={styles.upTo}>
            <View style={styles.flex}>
              {card.upTo === 'number' ? (
                <TextField
                  label={upToLabel(mode)}
                  value={upTo}
                  onChangeText={t => setUpTo(t.replace(/\D/g, ''))}
                  keyboardType="number-pad"
                  maxLength={5}
                />
              ) : (
                <Select
                  label={upToLabel(mode)}
                  placeholder="Seç"
                  value={upTo || null}
                  onChange={setUpTo}
                  options={card.pending.map(i => ({ value: i.id, label: describeItem(i, mode) }))}
                />
              )}
            </View>
            <Button label="Bitirdim" variant="secondary" disabled={busy || selection.length === 0} onPress={() => finish(selection)} />
          </View>
          {/* Yazılan sayının neyi göndereceği, göndermeden önce görünür. */}
          {upTo ? (
            <Text variant="caption" tone="muted" accessibilityLiveRegion="polite">
              {selection.length > 0
                ? `Gönderilecek: ${describeItems(selection, mode)} · ${count(selection.length)}`
                : 'Buraya kadar kalan çalışma yok.'}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.links}>
        {card.items.length > 1 ? (
          <LinkButton label={open ? 'Gizle' : 'Tek tek göster'} expanded={open} onPress={() => setOpen(o => !o)} />
        ) : null}
        {card.submitted.length > 0 ? (
          <LinkButton label={`Geri al (${count(card.submitted.length)})`} disabled={busy} onPress={() => undo.mutate(card.submitted.map(i => i.id))} />
        ) : null}
      </View>

      {open
        ? card.items.map(i => (
            <ItemRow
              key={i.id}
              item={i}
              mode={mode}
              busy={busy}
              queued={card.queued.includes(i)}
              onFinish={() => finish([i])}
              onUndo={() => undo.mutate([i.id])}
            />
          ))
        : null}
    </View>
  )
}

function LinkButton({
  label,
  of,
  disabled,
  expanded,
  onPress,
}: {
  label: string
  /** Satır düğmesinde hangi çalışma: ekran okuyucu için. */
  of?: string
  disabled?: boolean
  expanded?: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={of ? `${label}: ${of}` : label}
      accessibilityState={{ disabled: !!disabled, expanded }}
      disabled={disabled}
      onPress={onPress}
      style={styles.link}
    >
      <Text variant="small" tone="muted" style={{ fontWeight: '600' }}>
        {label}
      </Text>
    </Pressable>
  )
}

// Onaylanan çalışmada düğme yok (R7-06.04): geri almak öğretmenin kararı.
function ItemRow({
  item,
  mode,
  busy,
  queued,
  onFinish,
  onUndo,
}: {
  item: StudentHomeworkItem
  mode: string
  busy: boolean
  queued: boolean
  onFinish: () => void
  onUndo: () => void
}) {
  const { c } = useTheme()
  const name = item.book_tests?.title || describeItem(item, mode)
  const approved = item.status === 'completed'
  const submitted = item.status === 'pending_approval'
  const state = approved || submitted ? testStateLabel(approved ? 'completed' : 'pending_approval', 'student') : queued ? 'Gönderilecek' : item.rejected_at ? 'Tekrar bak' : null

  return (
    <View style={[styles.item, { borderColor: c.border }]}>
      <Icon
        name={approved || submitted || queued ? { ios: 'checkmark.circle.fill', android: 'check_circle' } : { ios: 'circle', android: 'radio_button_unchecked' }}
        size={18}
        color={approved || submitted ? 'success' : 'mutedForeground'}
      />
      <View style={styles.flex}>
        <Text variant="small">{name}</Text>
        <Text variant="caption" tone="muted" numberOfLines={1}>
          {[item.book_sections?.title, state].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {approved || queued ? null : (
        <LinkButton label={submitted ? 'Geri al' : 'Bitirdim'} of={name} disabled={busy} onPress={submitted ? onUndo : onFinish} />
      )}
    </View>
  )
}

export function PastDebt({ children, count }: { children: React.ReactNode; count: number }) {
  const [open, setOpen] = useState(false)
  const { c } = useTheme()
  return (
    <View style={styles.list}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(o => !o)}
        style={[styles.pastHead, { borderColor: c.border }]}
      >
        <Text style={{ fontWeight: '600', flexShrink: 1 }}>Geçmiş haftalardan kalanlar</Text>
        <View style={styles.pastCount}>
          <Text tone="muted">{count} açık</Text>
          <Arrow to={open ? 'up' : 'down'} />
        </View>
      </Pressable>
      {open ? children : null}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: space[3] },
  card: { padding: space[4], gap: space[4] },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3] },
  headLarge: { flexDirection: 'column', gap: space[2] },
  block: { gap: space[3], borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space[4] },
  names: { gap: space[1] },
  note: { borderRadius: radius.md, padding: space[3], gap: space[1] },
  upTo: { flexDirection: 'row', alignItems: 'flex-end', gap: space[2] },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[5] },
  link: { minHeight: MIN_TOUCH, justifyContent: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: space[3], borderTopWidth: StyleSheet.hairlineWidth },
  pastHead: { minHeight: MIN_TOUCH, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[3], borderTopWidth: 1, paddingTop: space[3] },
  pastCount: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
})
