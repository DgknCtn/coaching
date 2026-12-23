import { useRef, useState } from 'react'
import { View } from 'react-native'
import * as Haptics from 'expo-haptics'
import { space } from '@/theme/tokens'
import { Avatar } from '@/ui/avatar'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { Chips } from '@/ui/chips'
import { SwipeCard, type SwipeCardHandle } from '@/ui/swipe-card'
import { Text } from '@/ui/text'
import { WeekTrail } from '@/ui/week-trail'
import { BOOK, NAME, PAGE_RANGES, TEACHER_WEEK, TODAY } from './data'
import type { DemoStep } from './types'

const success = () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)

function Approve({ onDone }: { onDone: () => void }) {
  const card = useRef<SwipeCardHandle>(null)
  const [approved, setApproved] = useState(false)
  if (approved) return <Text variant="title">Onaylandı. Elif bunu hemen görür.</Text>
  return (
    <View style={{ gap: space[4] }}>
      <SwipeCard
        ref={card}
        testID="deneme-kaydir"
        labels={{ left: 'Geri gönder', right: 'Onayla' }}
        onSwipe={side => side === 'right'}
        onLeave={() => {
          success()
          setApproved(true)
          onDone()
        }}
      >
        <Card style={{ gap: space[3] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
            <Avatar name={NAME} size={48} />
            <View style={{ flex: 1 }}>
              <Text variant="title">{NAME}</Text>
              <Text variant="small" tone="muted">
                {BOOK}
              </Text>
            </View>
          </View>
          <Text>Sayfa 28–41 · 14 sayfa</Text>
        </Card>
      </SwipeCard>
      <Button label="Onayla" onPress={() => card.current?.leave('right')} />
    </View>
  )
}

function Assign({ onDone }: { onDone: () => void }) {
  const [range, setRange] = useState<string | null>(null)
  const [given, setGiven] = useState(false)
  if (given) return <Text variant="title">Sayfa {range} cuma gününe verildi.</Text>
  return (
    <Card style={{ gap: space[4] }}>
      <Text variant="title">{BOOK}</Text>
      <Chips label="Hangi sayfalar?" options={PAGE_RANGES.map(r => ({ value: r, label: `Sayfa ${r}` }))} value={range} onChange={setRange} />
      <Button
        label="Ödevi ver"
        disabled={!range}
        onPress={() => {
          success()
          setGiven(true)
          onDone()
        }}
      />
    </Card>
  )
}

const Week = () => (
  <Card style={{ gap: space[3] }}>
    <Text variant="title">{NAME}</Text>
    <WeekTrail days={TEACHER_WEEK} today={TODAY} />
    <Text tone="muted">Bugüne kadar verilen her çalışma bitti.</Text>
  </Card>
)

export const TEACHER_STEPS: DemoStep[] = [
  { title: 'Teslimi sağa kaydırıp onaylayın', Body: Approve },
  { title: 'Sayfaları seçin, ödevi verin', Body: Assign },
  { title: 'Elif’in haftası doluyor', Body: Week, free: true },
]
