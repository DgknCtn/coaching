import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'

import { todayDateString } from '@iz/shared/homework-status'
import type { MistakeView } from '@iz/shared/mistakes/load'
import { isDue, type ReviewResult } from '@iz/shared/mistakes/srs'
import { useMistakes, useReviewMistake } from '@/student/mistake-queries'
import { ReviewCard } from '@/student/review-card'
import { space } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Mascot } from '@/ui/mascot'
import { queryFallback } from '@/ui/query-fallback'
import { Screen, ScreenRoot } from '@/ui/screen'
import { Text } from '@/ui/text'

// TEKRAR OTURUMU (docs/mobil-ux-plan.md §6.2): kart çevrilir, "Bildim" ya da
// "Bilemedim". Kutu ve sonraki tekrar yalnız record_mistake_review ile değişir.
export default function Review() {
  const q = useMistakes()
  const review = useReviewMistake()
  // Oturumun listesi başta sabitlenir; cevaplar listeyi kaydırmaz.
  const [queue, setQueue] = useState<MistakeView[] | null>(null)
  const [i, setI] = useState(0)
  const [score, setScore] = useState({ knew: 0, missed: 0 })
  if (!queue && q.data) {
    const today = todayDateString()
    setQueue(q.data.mistakes.filter(m => isDue({ status: m.status, nextReviewOn: m.next_review_on }, today)))
  }

  function answer(m: MistakeView, result: ReviewResult) {
    const count = (n: 1 | -1) => setScore(s => ({ ...s, [result]: s[result] + n }))
    count(1)
    setI(n => n + 1)
    // Kaydedilemeyen kart sona döner; bildirimi sorgu gösterir.
    review.mutateAsync({ id: m.id, result }).catch(() => {
      count(-1)
      setQueue(list => list && [...list, m])
    })
  }

  if (!queue) return <Screen center>{queryFallback(q, { what: 'Tekrar kartların', sen: true })}</Screen>

  const m = queue[i]
  if (!m) {
    const done = score.knew + score.missed > 0
    return (
      <Screen center>
        <View style={styles.end} accessible accessibilityLiveRegion="polite">
          <Mascot pose={done ? 'cheer' : 'wave'} height={140} />
          <Text variant="title" style={styles.center}>
            {done ? 'Bugünkü tekrar bitti' : 'Bugün tekrar edilecek hata yok'}
          </Text>
          <Text tone="muted" style={styles.center}>
            {done ? result(score) : 'Yeni bir hata eklediğinde ilk tekrarı aynı gün.'}
          </Text>
        </View>
        <Button label="Deftere dön" onPress={() => router.back()} />
      </Screen>
    )
  }

  return (
    <ScreenRoot>
      <ReviewCard
        key={i}
        mistake={m}
        progress={
          <Text variant="small" tone="muted" accessibilityLiveRegion="polite">
            {i + 1} / {queue.length}
          </Text>
        }
        onAnswer={r => answer(m, r)}
      />
    </ScreenRoot>
  )
}

function result({ knew, missed }: { knew: number; missed: number }) {
  if (missed === 0) return `${knew} bildin. Hepsi daha seyrek karşına çıkacak.`
  return knew === 0 ? `${missed} hata yarın yeniden karşına çıkacak.` : `${knew} bildin, ${missed} tanesi yarın yeniden karşına çıkacak.`
}

const styles = StyleSheet.create({
  end: { alignItems: 'center', gap: space[3], paddingBottom: space[4] },
  center: { textAlign: 'center' },
})
