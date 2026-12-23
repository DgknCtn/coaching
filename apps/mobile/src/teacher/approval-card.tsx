import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import type { ApprovalGroup } from '@iz/shared/loaders/teacher-approvals'
import { overdueDays } from '@iz/shared/homework-status'
import { formatUnitCount } from '@iz/shared/unit-labels'
import { MIN_TOUCH, space, useTheme } from '@/theme/tokens'
import { ActionItem, ActionRow } from '@/ui/action-row'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { Arrow } from '@/ui/icon'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { useApproveItem, useApproveSelected, useRejectItem } from './approval-queries'

// Onay grubu kartı (Onaylar sekmesi ve öğrenci detayı ortak).
export function GroupCard({ group, mode }: { group: ApprovalGroup; mode: 'approval' | 'overdue' }) {
  const { c } = useTheme()
  const [open, setOpen] = useState(false)
  const [rejecting, setRejecting] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const approveAll = useApproveSelected()
  const approve = useApproveItem()
  const reject = useRejectItem()
  const busy = approveAll.isPending || approve.isPending || reject.isPending

  return (
    <Card style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(o => !o)} style={styles.head}>
        <View style={styles.flex}>
          <Text style={{ fontWeight: '600' }}>{group.studentName}</Text>
          <Text variant="small">{group.what}</Text>
          <Text variant="caption" tone="muted">
            {group.bookTitle} · {formatUnitCount(group.count, group.trackingMode)}
          </Text>
          {mode === 'overdue' ? (
            <Text variant="caption" tone="destructive">
              {`${overdueDays(group.dueDate)} gündür gecikiyor`}
            </Text>
          ) : null}
        </View>
        <Arrow to={open ? 'up' : 'down'} />
      </Pressable>

      {open
        ? group.items.map(i => (
            <View key={i.id} style={[styles.item, { borderColor: c.border }]}>
              <Text variant="small">{[i.sectionTitle, i.unitTitle].filter(Boolean).join(' · ') || 'Çalışma'}</Text>
              {mode === 'approval' ? (
                rejecting === i.id ? (
                  <View style={styles.block}>
                    <TextField label="İade notu (isteğe bağlı)" value={note} onChangeText={setNote} maxLength={500} placeholder="ör. Son iki soruyu tekrar çöz" multiline />
                    <ActionRow>
                      <ActionItem>
                        <Button label="Vazgeç" variant="ghost" onPress={() => setRejecting(null)} />
                      </ActionItem>
                      <ActionItem>
                        <Button
                          label="Geri gönder"
                          variant="secondary"
                          loading={reject.isPending}
                          onPress={() => reject.mutate({ id: i.id, note }, { onSuccess: () => { setRejecting(null); setNote('') } })}
                        />
                      </ActionItem>
                    </ActionRow>
                  </View>
                ) : (
                  <ActionRow>
                    <ActionItem>
                      <Button label="Geri gönder" variant="ghost" disabled={busy} onPress={() => setRejecting(i.id)} />
                    </ActionItem>
                    <ActionItem>
                      <Button label="Onayla" variant="secondary" disabled={busy} onPress={() => approve.mutate(i.id)} />
                    </ActionItem>
                  </ActionRow>
                )
              ) : null}
            </View>
          ))
        : null}

      {mode === 'approval' ? (
        <Button
          label={group.count > 1 ? `${group.count} çalışmayı onayla` : 'Onayla'}
          loading={approveAll.isPending}
          disabled={busy}
          onPress={() => approveAll.mutate(group.items.map(i => i.id))}
        />
      ) : null}
    </Card>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space[5], gap: space[4], flexGrow: 1 },
  block: { gap: space[2] },
  card: { padding: space[4], gap: space[2] },
  head: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  item: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space[2], gap: space[2] },
  row: { flexDirection: 'row', gap: space[2] },
  flex: { flex: 1 },
})
