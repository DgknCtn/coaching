import { useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import type { ApprovalGroup } from '@iz/shared/loaders/teacher-approvals'
import { formatUnitCount } from '@iz/shared/unit-labels'
import { space, useTheme } from '@/theme/tokens'
import { ActionItem, ActionRow } from '@/ui/action-row'
import { Avatar } from '@/ui/avatar'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { ListGroup } from '@/ui/list-group'
import { ListRow } from '@/ui/list-row'
import { Mascot } from '@/ui/mascot'
import { Sheet } from '@/ui/sheet'
import { SwipeCard, type SwipeCardHandle } from '@/ui/swipe-card'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { useDecisions } from './use-decisions'

const READY_NOTES = ['Eksik kalan yer var', 'Yanlışlarını yeniden çöz', 'Çözümlerini derste göster']

/** Onay bekleyen teslimler tek tek (docs/mobil-ux-plan.md §6.1). */
export function ApprovalDeck({ groups }: { groups: ApprovalGroup[] }) {
  const { surface } = useTheme()
  const { decide, isDecided } = useDecisions()
  const card = useRef<SwipeCardHandle>(null)
  const [returning, setReturning] = useState(false)
  const [note, setNote] = useState('')
  const left = groups.filter(g => !isDecided(g))
  const g = left[0]

  if (!g) {
    return (
      <View style={styles.done} accessible accessibilityLiveRegion="polite">
        <Mascot pose="cheer" height={150} />
        <Text variant="title">Hepsi tamam</Text>
        <Text tone="muted">Onay bekleyen teslim kalmadı.</Text>
      </View>
    )
  }

  return (
    <View style={styles.deck}>
      <Text variant="small" tone="muted" accessibilityLiveRegion="polite">
        {left.length} teslim
      </Text>
      <View style={left.length > 1 && styles.stack}>
        {left.length > 1 ? <View style={[styles.behind, surface]} /> : null}
        <SwipeCard
          key={g.key}
          ref={card}
          testID="onay-kaydir"
          labels={{ left: 'Geri gönder', right: 'Onayla' }}
          onSwipe={side => {
            if (side === 'left') setReturning(true)
            return side === 'right'
          }}
          onLeave={side => {
            decide({ group: g, approve: side === 'right', note: side === 'left' ? note.trim() : undefined })
            setNote('')
          }}
        >
          <Card style={styles.card}>
            <View style={styles.row}>
              <Avatar name={g.studentName} size={48} />
              <View style={styles.flex}>
                <Text variant="title">{g.studentName}</Text>
                <Text variant="small" tone="muted">
                  {g.bookTitle}
                </Text>
              </View>
            </View>
            <Text style={styles.what}>{g.what}</Text>
            <Text variant="small" tone="muted">
              {[formatUnitCount(g.count, g.trackingMode), sentLabel(g.submittedAt)].filter(Boolean).join(' · ')}
            </Text>
          </Card>
        </SwipeCard>
      </View>
      <ActionRow>
        <ActionItem>
          <Button label="Geri gönder" variant="secondary" onPress={() => setReturning(true)} />
        </ActionItem>
        <ActionItem>
          <Button label="Onayla" onPress={() => card.current?.leave('right')} />
        </ActionItem>
      </ActionRow>
      <Sheet visible={returning} onClose={() => setReturning(false)} title={`${g.studentName}: geri gönder`}>
        <ListGroup>
          {READY_NOTES.map(n => (
            <ListRow key={n} title={n} arrow={null} onPress={() => setNote(n)} />
          ))}
        </ListGroup>
        <TextField label="Not (isteğe bağlı)" value={note} onChangeText={setNote} maxLength={500} multiline placeholder="ör. Son iki soruyu yeniden çöz" />
        <Button
          label="Geri gönder"
          onPress={() => {
            setReturning(false)
            card.current?.leave('left')
          }}
        />
      </Sheet>
    </View>
  )
}

function sentLabel(iso: string | null): string | null {
  if (!iso) return null
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
  return days <= 0 ? 'bugün gönderildi' : `${days} gündür bekliyor`
}

const styles = StyleSheet.create({
  deck: { gap: space[4] },
  card: { padding: space[5], gap: space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  flex: { flex: 1 },
  what: { fontWeight: '600' },
  stack: { marginBottom: space[2] },
  // Destenin alttaki kartı: yalnız ucu görünür.
  behind: { position: 'absolute', left: space[3], right: space[3], bottom: -space[2], height: 60 },
  done: { alignItems: 'center', gap: space[2], paddingVertical: space[6] },
})
