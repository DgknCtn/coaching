import { useState, type ReactNode } from 'react'
import { Alert, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import type { AcademicTask } from '@iz/shared/academic-tasks'
import type { HaftamCard, HaftamDay } from '@iz/shared/haftam'
import { focusWork } from '@iz/shared/focus'
import { space } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Chips } from '@/ui/chips'
import { ListGroup } from '@/ui/list-group'
import { ListRow } from '@/ui/list-row'
import { Sheet } from '@/ui/sheet'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { useLastShown } from '@/ui/use-last-shown'
import { CheckCircle } from '@/ui/work-card'
import { useChecklistItem, useDeleteOwnTask, useItemNote, useMoveCard, useMoveTask, useTaskDone, useTaskMinutes } from './haftam-queries'
import { FocusStart } from './focus'
import { dayOptions } from './week-days'
import { ReturnedNote, taskDetail, useWeekWork, workDetail } from './week-work'

// KARTIN AYRINTISI (docs/mobil-ux-plan.md §6.2): not, gün, soru sayısı, geri
// al. Kartın üstünde bunların hiçbiri durmaz; kart yalnız bitirilir.

/** "Günsüz": işin günü yok, haftanın içinde bir yerde yapılacak. */
const NO_DAY = ''

function DayPicker({ days, today, current, onPick }: { days: HaftamDay[]; today: string; current: string | null; onPick: (date: string | null) => void }) {
  return (
    <Chips
      label="Gün"
      options={[...dayOptions(days, today, current), { value: NO_DAY, label: 'Günsüz' }]}
      value={current ?? NO_DAY}
      onChange={v => v !== null && v !== (current ?? NO_DAY) && onPick(v === NO_DAY ? null : v)}
    />
  )
}

type Common = { days: HaftamDay[]; today: string; onClose: () => void; onDone?: () => void }

export function WorkSheet({ card, currentDate, ...rest }: Common & { card: HaftamCard | null; currentDate: string | null }) {
  const shown = useLastShown(card)
  return (
    <Sheet visible={!!card} onClose={rest.onClose} title={shown?.bookTitle ?? ''}>
      {shown ? <WorkDetail key={shown.works.map(w => w.id).join()} card={shown} currentDate={currentDate} {...rest} /> : null}
    </Sheet>
  )
}

function WorkDetail({ card, currentDate, days, today, onClose, onDone }: Common & { card: HaftamCard; currentDate: string | null }) {
  const work = useWeekWork(card, onDone)
  const move = useMoveCard()
  const ids = card.works.map(w => w.id)
  const teacherNote = card.works.find(w => w.teacherNote)?.teacherNote
  // Onaylanan iş kapanmıştır; kuyruktaki iş sunucuya ulaşmadan değişmez.
  const open = !card.approved && !work.waiting
  // Kaydedilmemiş not varken sayfa kendiliğinden kapanmaz.
  const [writing, setWriting] = useState(false)
  return (
    <>
      <Text tone="muted">{[card.subject, workDetail(card)].filter(Boolean).join(' · ')}</Text>
      {card.hasReturned ? (
        <ReturnedNote note={teacherNote} />
      ) : teacherNote ? (
        <Labelled title="Öğretmeninin notu">
          <Text>{teacherNote}</Text>
        </Labelled>
      ) : null}
      {work.waiting ? <Text tone="muted">İnternet gelince gönderilecek</Text> : null}
      {card.approved ? <Text tone="success">Öğretmenin onayladı</Text> : null}
      {!work.done ? (
        <Button
          label="Bitirdim"
          onPress={() => {
            work.finish()
            onClose()
          }}
        />
      ) : open ? (
        <Button label="Geri al" variant="secondary" onPress={work.undo} />
      ) : null}
      {!work.done ? <FocusStart work={focusWork(card.bookTitle, [workDetail(card)])} onStart={onClose} /> : null}
      {open ? (
        <DayPicker
          days={days}
          today={today}
          current={currentDate}
          onPick={date => {
            move.mutate({ ids, date })
            if (!writing) onClose()
          }}
        />
      ) : null}
      {card.works.length === 1 ? <WorkNote id={card.works[0].id} note={card.works[0].note} onWriting={setWriting} /> : null}
      <ListGroup>
        <ListRow
          title="Soru sayını gir"
          subtitle="Doğru, yanlış, boş"
          onPress={() => {
            onClose()
            router.push({ pathname: '/soru', params: { ders: card.subject ?? '', kaynak: card.bookTitle } })
          }}
        />
      </ListGroup>
    </>
  )
}

function WorkNote({ id, note, onWriting }: { id: string; note: string | null; onWriting: (writing: boolean) => void }) {
  const save = useItemNote()
  const [text, setText] = useState(note ?? '')
  const change = (next: string) => {
    setText(next)
    onWriting(next !== (note ?? ''))
  }
  return (
    <View style={styles.block}>
      <TextField label="Notun" placeholder="Bu çalışmada neye dikkat ettin? (isteğe bağlı)" value={text} onChangeText={change} multiline maxLength={2000} />
      {text !== (note ?? '') ? <Button label="Notu kaydet" variant="secondary" loading={save.isPending} onPress={() => save.mutate({ id, text }, { onSuccess: () => onWriting(false) })} /> : null}
    </View>
  )
}

export function TaskSheet({ task, ...rest }: Common & { task: AcademicTask | null }) {
  const shown = useLastShown(task)
  return (
    <Sheet visible={!!task} onClose={rest.onClose} title={shown?.title ?? ''}>
      {shown ? <TaskDetail key={shown.id} task={shown} {...rest} /> : null}
    </Sheet>
  )
}

function TaskDetail({ task, days, today, onClose, onDone }: Common & { task: AcademicTask }) {
  const mark = useTaskDone()
  const tick = useChecklistItem()
  const move = useMoveTask()
  const remove = useDeleteOwnTask()
  const done = task.status === 'done'
  return (
    <>
      <Text tone="muted">{[task.scopeName, taskDetail(task), task.tracked ? 'öğretmenin takip ediyor' : null].filter(Boolean).join(' · ')}</Text>
      {task.kind === 'gorev' ? (
        <Button
          label={done ? 'Geri al' : 'Bitirdim'}
          variant={done ? 'secondary' : 'primary'}
          onPress={() => {
            mark.mutate({ id: task.id, done: !done }, { onSuccess: done ? undefined : onDone })
            if (!done) onClose()
          }}
        />
      ) : null}
      {task.kind === 'checklist' ? (
        <ListGroup title="Maddeler">
          {task.checklist.map(item => (
            <View key={item.id} style={styles.item}>
              <Text style={[styles.flex, item.done && styles.crossed]}>{item.title}</Text>
              <CheckCircle done={item.done} label={item.title} onToggle={next => tick.mutate({ id: item.id, done: next }, { onSuccess: onDone })} />
            </View>
          ))}
        </ListGroup>
      ) : null}
      {task.kind === 'sure' ? <Minutes task={task} onDone={onDone} /> : null}
      {!done ? <FocusStart work={focusWork(task.title, [task.scopeName])} taskId={task.kind === 'sure' ? task.id : undefined} onStart={onClose} /> : null}
      <DayPicker
        days={days}
        today={today}
        current={task.plannedForDate}
        onPick={date => {
          move.mutate({ id: task.id, date })
          onClose()
        }}
      />
      {task.createdByRole === 'student' && !task.tracked ? (
        <ListGroup>
          <ListRow
            title="Çalışmayı sil"
            tone="destructive"
            arrow={null}
            onPress={() =>
              Alert.alert('Çalışma silinsin mi?', 'Kendin eklediğin bu çalışma kalıcı olarak silinir.', [
                { text: 'Vazgeç', style: 'cancel' },
                {
                  text: 'Sil',
                  style: 'destructive',
                  onPress: () => {
                    onClose()
                    remove.mutate(task.id)
                  },
                },
              ])
            }
          />
        </ListGroup>
      ) : null}
    </>
  )
}

function Minutes({ task, onDone }: { task: AcademicTask; onDone?: () => void }) {
  const save = useTaskMinutes()
  const [text, setText] = useState('')
  const added = Number(text)
  return (
    <View style={styles.block}>
      <TextField label="Eklenecek dakika" value={text} onChangeText={t => setText(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="25" maxLength={4} />
      <Button
        label="Süreyi ekle"
        disabled={!added}
        loading={save.isPending}
        onPress={() =>
          save.mutate(
            { id: task.id, total: task.doneMinutes + added, added },
            {
              onSuccess: () => {
                setText('')
                onDone?.()
              },
            }
          )
        }
      />
    </View>
  )
}

function Labelled({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.label}>
      <Text variant="small" style={{ fontWeight: '600' }}>
        {title}
      </Text>
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  block: { gap: space[2] },
  label: { gap: 2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingLeft: space[4], paddingRight: space[2], paddingVertical: space[1] },
  crossed: { textDecorationLine: 'line-through' },
})
