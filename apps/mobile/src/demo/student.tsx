import { useState } from 'react'
import { View } from 'react-native'
import * as Haptics from 'expo-haptics'
import { space } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { Mascot } from '@/ui/mascot'
import { Text } from '@/ui/text'
import { WeekTrail } from '@/ui/week-trail'
import { WorkCard } from '@/ui/work-card'
import { BOOK, studentWeek, TODAY } from './data'
import type { DemoStep } from './types'

const success = () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)

function Finish({ onDone }: { onDone: () => void }) {
  const [done, setDone] = useState(false)
  return (
    <View style={{ gap: space[4] }}>
      <WeekTrail days={studentWeek(done ? 1 : 0)} today={TODAY} />
      <WorkCard
        now
        subject="Matematik"
        title={BOOK}
        detail="Sayfa 42–48"
        done={done}
        onToggle={next => {
          setDone(next)
          if (next) {
            success()
            onDone()
          }
        }}
      />
    </View>
  )
}

function Mistake({ onDone }: { onDone: () => void }) {
  const [added, setAdded] = useState(false)
  return (
    <Card style={{ gap: space[3] }}>
      <Text variant="small" tone="muted">
        Matematik · Yaş problemleri
      </Text>
      <Text>Bir baba 36, kızı 8 yaşında. Kaç yıl sonra babanın yaşı kızının yaşının 3 katı olur?</Text>
      {added ? (
        <Text variant="title">Defterinde. Unutmaya yakın yeniden sorulur.</Text>
      ) : (
        <Button
          label="Hata Defteri’ne ekle"
          onPress={() => {
            success()
            setAdded(true)
            onDone()
          }}
        />
      )}
    </Card>
  )
}

/** Tam ekran kutlama yerine sayfa içinde: "Geç" ve ilerleme görünür kalır. */
function Day({ onDone }: { onDone: () => void }) {
  const [done, setDone] = useState(false)
  return (
    <View style={{ gap: space[4] }}>
      {done ? (
        <View style={{ alignItems: 'center', gap: space[3] }} accessibilityLiveRegion="polite">
          <Mascot pose="cheer" height={140} />
          <Text variant="title">Bugünün izi tamam.</Text>
        </View>
      ) : null}
      <WeekTrail days={studentWeek(done ? 2 : 1)} today={TODAY} />
      {done ? null : (
        <WorkCard
          now
          subject="Fizik"
          title="Basınç Testleri"
          detail="Test 5"
          done={false}
          onToggle={() => {
            success()
            setDone(true)
            onDone()
          }}
        />
      )}
    </View>
  )
}

export const STUDENT_STEPS: DemoStep[] = [
  { title: 'İlk çalışmayı bitir, izin uzasın', Body: Finish },
  { title: 'Takıldığın soruyu sakla', Body: Mistake },
  { title: 'Son çalışmayla günü kapat', Body: Day },
]
