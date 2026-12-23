import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import type { AcademicTask } from '@iz/shared/academic-tasks'
import type { HaftamCard } from '@iz/shared/haftam'
import { radius, space, useTheme } from '@/theme/tokens'
import { Text } from '@/ui/text'
import { WorkCard } from '@/ui/work-card'
import { useAcornLaunch } from './acorn-flight'
import { useCompleteCard, useTaskDone, useUndoCard } from './haftam-queries'
import { usePendingWorkIds } from './outbox-sync'
import { useStudent } from './use-student'

// HAFTANIN İŞİ. Web Haftam ile aynı kurallar: daire kartın bütün kalemlerini
// teslim eder; onaylanan kart geri alınmaz; iade "red" değil "Tekrar bak".

/** Kartın teslim durumu. Kuyrukta bekleyen kart bitmiş görünür, gönderilene kadar geri alınamaz. */
export function useWeekWork(card: HaftamCard, onDone?: () => void) {
  const complete = useCompleteCard({ quiet: true })
  const undo = useUndoCard()
  const pending = usePendingWorkIds(useStudent().data?.studentId)
  const ids = card.works.map(w => w.id)
  const inQueue = ids.some(id => pending.has(id))
  const busy = complete.isPending || undo.isPending
  return {
    done: card.submitted || inQueue,
    /** Gönderim sürerken yazılmaz: çoğu zaman yarım saniye sürer. */
    waiting: inQueue && !complete.isPending,
    finish: () => {
      if (!busy) complete.mutate({ ids, label: `${card.bookTitle} ${card.unitLabel}`.trim() }, { onSuccess: onDone })
    },
    undo: () => {
      if (!busy) undo.mutate(ids)
    },
  }
}

export const workDetail = (card: HaftamCard) => [card.sectionTitle, card.unitLabel].filter(Boolean).join(' · ')

/** Öğretmenin geri gönderdiği iş. */
export function ReturnedNote({ note }: { note?: string | null }) {
  const { c } = useTheme()
  return (
    <View style={[styles.returned, { backgroundColor: c.warningSubtle }]}>
      <Text variant="small" style={{ fontWeight: '600', color: c.warningForeground }}>
        Tekrar bak
      </Text>
      {note ? (
        <Text variant="small" style={{ color: c.warningForeground }}>
          {note}
        </Text>
      ) : null}
    </View>
  )
}

export function WeekWork({ card, now, onOpen, onDone, children }: { card: HaftamCard; now?: boolean; onOpen: () => void; onDone?: () => void; children?: ReactNode }) {
  const launch = useAcornLaunch()
  const work = useWeekWork(card, onDone)
  const teacherNote = card.works.find(w => w.teacherNote)?.teacherNote
  const lines = [
    work.waiting ? 'İnternet gelince gönderilecek' : null,
    card.approved ? 'Öğretmenin onayladı' : null,
    card.lateAdded && !card.submitted ? 'Hafta ortasında eklendi' : null,
  ].filter(l => l !== null)
  return (
    <WorkCard
      subject={card.subject}
      title={card.bookTitle}
      detail={workDetail(card)}
      now={now}
      done={work.done}
      disabled={card.approved || work.waiting}
      onOpen={onOpen}
      onToggle={(done, at) => {
        if (!done) return work.undo()
        launch?.(at)
        work.finish()
      }}
    >
      {card.hasReturned || lines.length > 0 || children ? (
        <>
          {card.hasReturned ? <ReturnedNote note={teacherNote} /> : null}
          {lines.map(line => (
            <Text key={line} variant="caption" tone={line === 'Öğretmenin onayladı' ? 'success' : 'muted'} style={{ fontWeight: '600' }}>
              {line}
            </Text>
          ))}
          {children}
        </>
      ) : null}
    </WorkCard>
  )
}

/** Görevin ilerlemesi: "1/2 madde", "20/60 dk". Tek adımlı görevde yok. */
export function taskDetail(task: AcademicTask): string {
  const progress =
    task.kind === 'checklist'
      ? `${task.checklist.filter(i => i.done).length}/${task.checklist.length} madde`
      : task.kind === 'sure'
        ? `${[task.doneMinutes, task.targetMinutes].filter(m => m !== null).join('/')} dk`
        : null
  return [progress, task.createdByRole === 'student' ? 'kendi çalışman' : null].filter(Boolean).join(' · ')
}

/** Öğretmenin verdiği ya da öğrencinin kendine yazdığı akademik görev. */
export function WeekTask({ task, now, onOpen, onDone }: { task: AcademicTask; now?: boolean; onOpen: () => void; onDone?: () => void }) {
  const mark = useTaskDone()
  return (
    <WorkCard
      subject={task.scopeName}
      title={task.title}
      detail={taskDetail(task)}
      now={now}
      done={task.status === 'done'}
      onOpen={onOpen}
      onToggle={task.kind === 'gorev' ? done => mark.mutate({ id: task.id, done }, { onSuccess: onDone }) : undefined}
    />
  )
}

const styles = StyleSheet.create({
  returned: { borderRadius: radius.md, borderCurve: 'continuous', padding: space[2], paddingHorizontal: space[3], gap: 2 },
})
