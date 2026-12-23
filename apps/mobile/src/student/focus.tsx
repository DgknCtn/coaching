import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { randomUUID } from 'expo-crypto'
import {
  FOCUS_MAX_MINUTES,
  FREE_WORK_TITLE,
  focusMinutes,
  focusStart,
  formatFocusClock,
  formatFocusMinutes,
  looksForgotten,
  sameWork,
  type FocusWork,
  type RunningFocus,
} from '@iz/shared/focus'
import { space } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { Sheet } from '@/ui/sheet'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { toast } from '@/ui/toast'
import { useDeleteFocus, useFocusReport, useRecordFocus } from './focus-queries'
import { useRunningFocus, writeFocus } from './focus-store'
import { FocusWorks } from './focus-works'
import { useStudent } from './use-student'

// ÇALIŞMA SAYACI. Web ile aynı kurallar: tek sayaç, 1 dakikanın altı
// yazılmaz, iki saati geçen sayaçta gerçek süre öğrenciye sorulur.

/** İşin ayrıntısındaki "Süre tut". */
export function FocusStart({ work, taskId, label = 'Süre tut', onStart }: { work: FocusWork | null; taskId?: string; label?: string; onStart?: () => void }) {
  const running = useRunningFocus(useStudent().data?.studentId)
  if (running && sameWork(running.work, work)) return <Text tone="muted">Süre tutuluyor</Text>
  return (
    <Button
      label={label}
      variant="secondary"
      onPress={() => {
        if (running) return toast.error('Önce süren çalışmayı bitir.')
        writeFocus({ id: randomUUID(), startedAt: Date.now(), work, taskId })
        onStart?.()
      }}
    />
  )
}

/** Haftam'ın başında süren çalışma. Sayaç yoksa hiç çizilmez. */
export function FocusRunning() {
  const running = useRunningFocus(useStudent().data?.studentId)
  return running ? <Running key={running.id} running={running} /> : null
}

function Running({ running }: { running: RunningFocus }) {
  const [now, setNow] = useState(() => Date.now())
  const [asking, setAsking] = useState(false)
  const [typed, setTyped] = useState('')
  const record = useRecordFocus()
  const remove = useDeleteFocus()
  const stopped = running.stoppedMinutes

  useEffect(() => {
    if (stopped) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [stopped])

  function save(minutes: number) {
    const { id, work, taskId } = running
    const startedAt = new Date(focusStart(running.startedAt, Date.now(), minutes)).toISOString()
    setAsking(false)
    record.mutate(
      { id, startedAt, minutes, work, taskId },
      {
        onSuccess: () => {
          writeFocus(null)
          toast.undo(`${formatFocusMinutes(minutes)} kaydedildi.`, () => remove.mutate({ id, minutes, taskId }, { onError: e => toast.error(e.message) }))
        },
        onError: e => {
          // Kayıt kaybolmaz, süre de akmaz: aynı dakika yeniden gönderilir.
          writeFocus({ ...running, stoppedMinutes: minutes })
          toast.error(e.message)
        },
      }
    )
  }

  function finish() {
    if (stopped) return save(stopped)
    const at = Date.now()
    if (looksForgotten(running.startedAt, at)) return setAsking(true)
    const minutes = focusMinutes(running.startedAt, at)
    if (minutes >= 1) return save(minutes)
    writeFocus(null)
    toast.success('1 dakikadan kısa çalışma kaydedilmedi.')
  }

  const minutes = Number(typed)
  const valid = Number.isInteger(minutes) && minutes >= 1 && minutes <= FOCUS_MAX_MINUTES
  const clock = stopped ? formatFocusMinutes(stopped) : formatFocusClock(now - running.startedAt)
  return (
    <Card style={styles.running}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Text style={styles.bold} numberOfLines={2}>
            {running.work?.title ?? FREE_WORK_TITLE}
          </Text>
          <Text variant="small" tone="muted" numberOfLines={2}>
            {stopped ? 'Henüz kaydedilmedi' : (running.work?.detail ?? 'Süre tutuluyor')}
          </Text>
        </View>
        <Text variant="title" style={styles.clock} accessibilityLabel={`Geçen süre ${stopped ? clock : formatFocusMinutes(focusMinutes(running.startedAt, now))}`}>
          {clock}
        </Text>
      </View>
      <Button label={stopped ? 'Tekrar dene' : 'Durdur ve kaydet'} loading={record.isPending} onPress={finish} />
      <Sheet visible={asking} onClose={() => setAsking(false)} title="Sayaç açık kalmış olabilir">
        <TextField label="Gerçekte kaç dakika çalıştın?" value={typed} onChangeText={v => setTyped(v.replace(/\D/g, ''))} keyboardType="number-pad" />
        <Button label="Kaydet" disabled={!valid} onPress={() => save(minutes)} />
        <Button label="Kaydetme" variant="ghost" onPress={() => writeFocus(null)} />
      </Sheet>
    </Card>
  )
}

/** Son 7 gün ve ödevi olmayan çalışma. */
export function FocusSummary() {
  const report = useFocusReport().data
  if (!report?.available) return null
  return (
    <Card style={styles.running}>
      <Text variant="title" accessibilityRole="header">
        Çalışma sürem
      </Text>
      <Text tone="muted">
        {report.sessions === 0 ? 'Son 7 günde kayıt yok. Bir işine dokunup "Süre tut" ile başla.' : `Son 7 gün: ${formatFocusMinutes(report.minutes)}, ${report.activeDays} gün`}
      </Text>
      <FocusWorks works={report.works} />
      <FocusStart work={null} label="Serbest çalış" />
    </Card>
  )
}

const styles = StyleSheet.create({
  running: { gap: space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
  clock: { fontVariant: ['tabular-nums'] },
})
