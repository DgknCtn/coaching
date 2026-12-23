import type { ReactNode } from 'react'
import { Alert, StyleSheet, View } from 'react-native'
import { formatIsoDayDate } from '@iz/shared/service-structure'
import type { MistakeView } from '@iz/shared/mistakes/load'
import { REASON_LABEL } from '@iz/shared/mistakes/reasons'
import { isDue, MAX_BOX } from '@iz/shared/mistakes/srs'
import { space } from '@/theme/tokens'
import { ListGroup } from '@/ui/list-group'
import { ListRow } from '@/ui/list-row'
import { Sheet } from '@/ui/sheet'
import { Text } from '@/ui/text'
import { useLastShown } from '@/ui/use-last-shown'
import { PhotoFull } from './mistake-photo'
import { useArchiveMistake, useDeleteMistake } from './mistake-queries'

/** "Senin cevabın B, doğrusu D"; biri yazılmadıysa ondan söz edilmez. */
export function answerLine(m: Pick<MistakeView, 'student_answer' | 'correct_answer'>): string | null {
  if (m.student_answer && m.correct_answer) return `Senin cevabın ${m.student_answer}, doğrusu ${m.correct_answer}`
  if (m.correct_answer) return `Doğru cevap ${m.correct_answer}`
  return m.student_answer ? `Senin cevabın ${m.student_answer}` : null
}

function schedule(m: MistakeView, today: string): string {
  if (m.status === 'learned') return 'Öğrenildi; artık tekrar gelmez'
  const next = isDue({ status: m.status, nextReviewOn: m.next_review_on }, today) ? 'bugün tekrar et' : `sıradaki ${formatIsoDayDate(m.next_review_on)}`
  return `Tekrar adımı ${m.box}/${MAX_BOX} · ${next}`
}

/** Kaydın ayrıntısı: soru, cevaplar, çözüm, notlar; arşiv ve silme en altta. */
export function MistakeSheet({ mistake, today, onClose }: { mistake: MistakeView | null; today: string; onClose: () => void }) {
  const m = useLastShown(mistake)
  return (
    <Sheet visible={!!mistake} onClose={onClose} title={m ? (m.topic ?? m.subject) : ''}>
      {m ? <Detail key={m.id} m={m} today={today} onClose={onClose} /> : null}
    </Sheet>
  )
}

function Detail({ m, today, onClose }: { m: MistakeView; today: string; onClose: () => void }) {
  const archive = useArchiveMistake()
  const remove = useDeleteMistake()
  const answers = answerLine(m)
  return (
    <>
      <Text tone="muted">{[m.topic ? m.subject : null, REASON_LABEL[m.reason], m.source, m.page_ref].filter(Boolean).join(' · ')}</Text>
      {m.questionPhotoUrl ? <PhotoFull photo={{ url: m.questionPhotoUrl, path: m.question_photo_path }} label="Soru fotoğrafı" /> : null}
      {answers ? <Text style={{ fontWeight: '600' }}>{answers}</Text> : null}
      {m.solution_note || m.solutionPhotoUrl ? (
        <Labelled title="Çözüm">
          {m.solution_note ? <Text>{m.solution_note}</Text> : null}
          {m.solutionPhotoUrl ? <PhotoFull photo={{ url: m.solutionPhotoUrl, path: m.solution_photo_path }} label="Çözüm fotoğrafı" /> : null}
        </Labelled>
      ) : null}
      {m.teacher_note ? (
        <Labelled title="Öğretmeninin notu">
          <Text>{m.teacher_note}</Text>
        </Labelled>
      ) : null}
      <Text variant="small" tone={m.status === 'learned' ? 'success' : 'muted'}>
        {schedule(m, today)}
      </Text>
      <ListGroup>
        <ListRow
          title="Arşive taşı"
          subtitle="Defterde ve tekrarda görünmez, silinmez"
          arrow={null}
          onPress={() => {
            onClose()
            archive.mutate(m.id)
          }}
        />
        <ListRow
          title="Kaydı sil"
          tone="destructive"
          arrow={null}
          onPress={() =>
            Alert.alert('Kayıt silinsin mi?', 'Bu hata ve fotoğrafları kalıcı olarak silinir.', [
              { text: 'Vazgeç', style: 'cancel' },
              {
                text: 'Sil',
                style: 'destructive',
                onPress: () => {
                  onClose()
                  remove.mutate(m.id)
                },
              },
            ])
          }
        />
      </ListGroup>
    </>
  )
}

function Labelled({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.block}>
      <Text variant="small" style={{ fontWeight: '600' }}>
        {title}
      </Text>
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  block: { gap: space[2] },
})
