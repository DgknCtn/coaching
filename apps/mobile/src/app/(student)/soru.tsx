import { useMemo, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'

import { todayDateString } from '@iz/shared/homework-status'
import { examTagsFor, formatNet, net, penaltyDivisor, type ExamTag } from '@iz/shared/mistakes/net'
import { questionDays } from '@iz/shared/mistakes/analytics'
import { todayStats } from '@iz/shared/mistakes/today'
import { useDeleteQuestionLog, useLogQuestions, useMistakeFormOptions, useMistakes } from '@/student/mistake-queries'
import { useStudent } from '@/student/use-student'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Chips } from '@/ui/chips'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { toast } from '@/ui/toast'

// SORU TAKİBİM — web /student/soru ile aynı hesap (@iz/shared/mistakes):
// günlük çözülen soru, net ve doğruluk.
const OTHER = '__diger__'

function Counter({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const { c } = useTheme()
  const btn = (delta: number, sign: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} ${delta > 0 ? 'artır' : 'azalt'}`}
      onPress={() => onChange(Math.min(1000, Math.max(0, value + delta)))}
      style={[styles.step, { borderColor: c.border }]}
    >
      <Text variant="lead">{sign}</Text>
    </Pressable>
  )
  return (
    <View style={styles.counter}>
      <Text variant="small" tone="muted">
        {label}
      </Text>
      <View style={styles.counterRow}>
        {btn(-1, '−')}
        <Text variant="title" accessibilityLabel={`${label} ${value}`} style={styles.count}>
          {value}
        </Text>
        {btn(1, '+')}
      </View>
    </View>
  )
}

export default function QuestionLog() {
  const student = useStudent().data
  const data = useMistakes().data
  const options = useMistakeFormOptions().data
  const log = useLogQuestions()
  const remove = useDeleteQuestionLog()
  const today = todayDateString()
  const tags = useMemo(() => examTagsFor(student?.examType), [student?.examType])
  const [examTag, setExamTag] = useState<ExamTag | null>(null)
  const [scopeId, setScopeId] = useState<string | null>(null)
  const [subjectText, setSubjectText] = useState('')
  const [topicText, setTopicText] = useState('')
  const [sourceText, setSourceText] = useState('')
  const [counts, setCounts] = useState({ correct: 0, wrong: 0, blank: 0 })

  const tag = examTag ?? tags[0] ?? 'GENEL'
  const liveNet = net(counts.correct, counts.wrong, penaltyDivisor(tag))
  const total = counts.correct + counts.wrong + counts.blank
  const stats = data ? todayStats(data, today) : null
  const todayLogs = (data?.logs ?? []).filter(l => l.log_date === today)
  const history = data
    ? questionDays(
        data.logs
          .filter(l => l.log_date !== today)
          .map(l => ({ logDate: l.log_date, correct: l.correct, wrong: l.wrong, blank: l.blank, divisor: l.penalty_divisor }))
      )
    : []
  const isOther = scopeId === OTHER || !options?.subjects.length

  function submit() {
    log.mutate(
      {
        logDate: today,
        examTag: tag,
        scopeId: isOther ? null : scopeId,
        subjectText: isOther ? subjectText : null,
        topicText,
        sourceText,
        ...counts,
      },
      {
        onSuccess: () => {
          toast.success(`${total} soru kaydedildi · net ${formatNet(liveNet)}`)
          setCounts({ correct: 0, wrong: 0, blank: 0 })
          setTopicText('')
        },
      }
    )
  }

  return (
    <Screen>
      <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12}>
        <Text tone="primary">‹ Geri</Text>
      </Pressable>
      <Text variant="heading" accessibilityRole="header">
        Soru Takibim
      </Text>
      <Text tone="muted">Çözdüğün soruları gir; net ve doğruluk kendiliğinden hesaplanır.</Text>

      {stats ? (
        <View style={styles.metrics}>
          <Text>
            Bugün <Text style={{ fontWeight: '700' }}>{stats.questionsToday}</Text>
            {data?.targets.dailyQuestions ? ` / hedef ${data.targets.dailyQuestions}` : ''} · net {formatNet(stats.netToday)}
          </Text>
          <Text variant="small" tone="muted">
            Gün serisi {stats.dayStreak} · son 7 gün {stats.questions7d} soru
            {stats.accuracy7d !== null ? ` · %${stats.accuracy7d} doğru` : ''}
          </Text>
        </View>
      ) : null}

      {tags.length > 1 ? <Chips label="Sınav" options={tags.map(t => ({ value: t, label: t }))} value={tag} onChange={v => setExamTag(v ?? tags[0])} /> : null}
      {options?.subjects.length ? (
        <Chips
          label="Ders"
          options={[...options.subjects.map(s => ({ value: s.id, label: s.name })), { value: OTHER, label: 'Diğer' }]}
          value={scopeId}
          onChange={setScopeId}
        />
      ) : null}
      {isOther ? <TextField label="Ders adı" value={subjectText} onChangeText={setSubjectText} maxLength={80} placeholder="Ders adı" /> : null}
      <TextField label="Konu (isteğe bağlı)" value={topicText} onChangeText={setTopicText} maxLength={120} placeholder="ör. Paragraf" />
      <TextField label="Kaynak (isteğe bağlı)" value={sourceText} onChangeText={setSourceText} maxLength={160} placeholder="ör. Deneme 4" />

      <View style={styles.counters}>
        <Counter label="Doğru" value={counts.correct} onChange={v => setCounts(c => ({ ...c, correct: v }))} />
        <Counter label="Yanlış" value={counts.wrong} onChange={v => setCounts(c => ({ ...c, wrong: v }))} />
        <Counter label="Boş" value={counts.blank} onChange={v => setCounts(c => ({ ...c, blank: v }))} />
      </View>
      <Text tone="muted" accessibilityLiveRegion="polite">
        {total} soru · net {formatNet(liveNet)}
      </Text>
      <Button label="Kaydet" loading={log.isPending} disabled={total === 0} onPress={submit} />

      {todayLogs.length ? (
        <View style={styles.block}>
          <Text style={{ fontWeight: '600' }}>Bugünkü kayıtlar</Text>
          {todayLogs.map(l => (
            <View key={l.id} style={styles.row}>
              <Text style={styles.flex}>
                {l.subject} · {l.correct}D {l.wrong}Y {l.blank}B
              </Text>
              <Button label="Sil" variant="ghost" onPress={() => remove.mutate(l.id)} />
            </View>
          ))}
        </View>
      ) : null}

      {history.length ? (
        <View style={styles.block}>
          <Text style={{ fontWeight: '600' }}>Son 30 gün</Text>
          {history.map(d => (
            <View key={d.day} style={styles.row}>
              <Text style={styles.flex}>{d.day.split('-').reverse().join('.')}</Text>
              <Text tone="muted">
                {d.total} soru · net {formatNet(d.net)}
                {d.accuracy !== null ? ` · %${d.accuracy}` : ''}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  metrics: { gap: space[1] },
  counters: { flexDirection: 'row', gap: space[2] },
  counter: { flex: 1, gap: space[1], alignItems: 'center' },
  counterRow: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  step: { width: MIN_TOUCH, height: MIN_TOUCH, borderWidth: 1, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  count: { minWidth: 36, textAlign: 'center', fontVariant: ['tabular-nums'] },
  block: { gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  flex: { flex: 1 },
})
