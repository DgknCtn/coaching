import { useMemo, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { Image } from 'expo-image'
import { useQueryClient } from '@tanstack/react-query'

import { todayDateString } from '@iz/shared/homework-status'
import { REASON_LABEL } from '@iz/shared/mistakes/reasons'
import { isDue } from '@iz/shared/mistakes/srs'
import { useMistakes, useReviewMistake } from '@/student/mistake-queries'
import { radius, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { EmptyState } from '@/ui/empty-state'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { queryFallback } from '@/ui/query-fallback'

// TEKRAR OTURUMU — web review-session ile aynı akış: soru (fotoğraf ve
// bilgi) → "Cevabı göster" → "Bildim / Bilemedim". Kutu ve sonraki tekrar
// yalnız record_mistake_review ile değişir.
export default function Review() {
  const { c } = useTheme()
  const q = useMistakes()
  const review = useReviewMistake()
  const qc = useQueryClient()
  const today = todayDateString()
  // Oturumun listesi başta sabitlenir; cevaplar listeyi kaydırmaz.
  const loaded = q.dataUpdatedAt !== 0
  const queue = useMemo(
    () => (q.data?.mistakes ?? []).filter(m => isDue({ status: m.status as 'review', nextReviewOn: m.next_review_on }, today)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loaded]
  )
  const [i, setI] = useState(0)
  const [shown, setShown] = useState(false)
  const [score, setScore] = useState({ knew: 0, missed: 0 })
  const m = queue[i]

  function finish() {
    void qc.invalidateQueries({ queryKey: ['student'] })
    router.back()
  }

  function answer(result: 'knew' | 'missed') {
    if (!m) return
    review.mutate(
      { id: m.id, result },
      {
        onSuccess: () => {
          setScore(s => ({ ...s, [result]: s[result] + 1 }))
          setShown(false)
          setI(n => n + 1)
        },
      }
    )
  }

  const fb = queryFallback(q, { what: 'Tekrar kartların', sen: true })
  if (fb) return <Screen center>{fb}</Screen>

  if (!m) {
    const done = score.knew + score.missed
    return (
      <Screen center>
        <EmptyState
          icon={{ ios: 'checkmark.seal', android: 'verified' }}
          title={done > 0 ? 'Bugünkü tekrar bitti' : 'Bugün tekrar edilecek hata yok'}
          description={done > 0 ? `${score.knew} bildin, ${score.missed} tekrar karşına çıkacak.` : 'Yeni bir hata eklediğinde ilk tekrarı aynı gün.'}
        />
        <Button label="Deftere dön" onPress={finish} />
      </Screen>
    )
  }

  return (
    <Screen>
      <Pressable accessibilityRole="button" onPress={finish} hitSlop={12}>
        <Text tone="primary">‹ Bitir</Text>
      </Pressable>
      <Text variant="small" tone="muted" accessibilityLiveRegion="polite">
        {i + 1} / {queue.length}
      </Text>
      <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
        {m.questionPhotoUrl ? <Image source={{ uri: m.questionPhotoUrl }} style={styles.photo} contentFit="contain" accessibilityLabel="Soru fotoğrafı" /> : null}
        <Text variant="lead" style={{ fontWeight: '600' }}>
          {m.subject}
          {m.topic ? ` · ${m.topic}` : ''}
        </Text>
        <Text variant="small" tone="muted">
          {[m.source, m.page_ref, REASON_LABEL[m.reason]].filter(Boolean).join(' · ')}
        </Text>
        {shown ? (
          <View style={styles.block}>
            <Text>
              Doğru cevap: <Text style={{ fontWeight: '700' }}>{m.correct_answer ?? '—'}</Text>
            </Text>
            {m.solutionPhotoUrl ? <Image source={{ uri: m.solutionPhotoUrl }} style={styles.photo} contentFit="contain" accessibilityLabel="Çözüm fotoğrafı" /> : null}
            {m.solution_note ? <Text variant="small">{m.solution_note}</Text> : null}
            {m.teacher_note ? <Text variant="small" tone="muted">Öğretmenin notu: {m.teacher_note}</Text> : null}
          </View>
        ) : null}
      </View>
      {shown ? (
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button label="Bilemedim" variant="secondary" loading={review.isPending} onPress={() => answer('missed')} />
          </View>
          <View style={styles.flex}>
            <Button label="Bildim" loading={review.isPending} onPress={() => answer('knew')} />
          </View>
        </View>
      ) : (
        <Button label="Cevabı göster" variant="secondary" onPress={() => setShown(true)} />
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[2] },
  block: { gap: space[2], marginTop: space[2] },
  row: { flexDirection: 'row', gap: space[3] },
  flex: { flex: 1 },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.lg },
})
