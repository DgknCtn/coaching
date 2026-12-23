import { useState } from 'react'
import { parseQuickTask } from '@iz/shared/academic-tasks'
import type { HaftamDay } from '@iz/shared/haftam'
import { Button } from '@/ui/button'
import { Chips } from '@/ui/chips'
import { SegmentedControl } from '@/ui/segmented-control'
import { Sheet } from '@/ui/sheet'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { toast } from '@/ui/toast'
import { courseIn } from './course-in'
import { useAddOwnTask, useAddPersonal, useDayNote } from './haftam-queries'
import { dayName } from './week-days'

// "+": çalışma, kendine madde ve günün notu tek yerde (docs/mobil-ux-plan.md
// §6.2). Haftam'da sürekli açık metin kutusu durmaz; hepsi seçili güne yazılır.

export type AddKind = 'work' | 'personal' | 'note'
type Course = { id: string; name: string }
type Props = { day: HaftamDay; today: string; courses: Course[]; initial?: AddKind; onClose: () => void }

export function AddSheet({ visible, ...props }: Props & { visible: boolean }) {
  return (
    <Sheet visible={visible} onClose={props.onClose} title={`${dayName(props.day, props.today)} için ekle`}>
      <AddForm {...props} />
    </Sheet>
  )
}

function AddForm({ day, courses, initial = 'work', onClose }: Props) {
  // Ders tanımlı değilse çalışma yazılamaz; seçenek hiç görünmez.
  const kinds = [
    ...(courses.length > 0 ? [{ value: 'work' as const, label: 'Çalışma' }] : []),
    { value: 'personal' as const, label: 'Kendime' },
    { value: 'note' as const, label: 'Günün notu' },
  ]
  const [kind, setKind] = useState<AddKind>(kinds.some(k => k.value === initial) ? initial : kinds[0].value)
  return (
    <>
      <SegmentedControl label="Ne ekleyeceksin?" options={kinds} value={kind} onChange={setKind} />
      {kind === 'work' ? <OwnWork date={day.date} courses={courses} onClose={onClose} /> : null}
      {kind === 'personal' ? <Personal date={day.date} onClose={onClose} /> : null}
      {kind === 'note' ? <Note date={day.date} note={day.dayNote} onClose={onClose} /> : null}
    </>
  )
}

/** Web'deki tek satırlık girişle aynı ayrıştırma (parseQuickTask). */
function OwnWork({ date, courses, onClose }: { date: string; courses: Course[]; onClose: () => void }) {
  const add = useAddOwnTask()
  const [text, setText] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const course = picked ?? courseIn(text, courses)

  function submit() {
    const task = parseQuickTask(text)
    if (!task) return
    if (!course) return toast.error('Hangi ders için? Ders seç.')
    add.mutate({ scopeId: course, kind: task.kind, title: task.title, targetMinutes: task.targetMinutes, checklist: task.checklist, plannedForDate: date }, { onSuccess: onClose })
  }

  return (
    <>
      <TextField label="Ne çalışacaksın?" placeholder="coğrafya okul notlarını tekrar et" value={text} onChangeText={setText} maxLength={300} autoFocus />
      <Text variant="small" tone="muted">
        Süre yazarsan (45 dk paragraf) ilerlemeni dakikayla tutarsın.
      </Text>
      {courses.length > 1 ? <Chips label="Ders" options={courses.map(c => ({ value: c.id, label: c.name }))} value={course} onChange={setPicked} /> : null}
      <Button label="Ekle" disabled={!text.trim()} loading={add.isPending} onPress={submit} />
    </>
  )
}

function Personal({ date, onClose }: { date: string; onClose: () => void }) {
  const add = useAddPersonal()
  const [title, setTitle] = useState('')
  return (
    <>
      <TextField label="Kendine not" placeholder="Kurs 17.00" value={title} onChangeText={setTitle} maxLength={200} autoFocus />
      <Text variant="small" tone="muted">
        Yalnız sen görürsün.
      </Text>
      <Button label="Ekle" disabled={!title.trim()} loading={add.isPending} onPress={() => add.mutate({ date, title: title.trim() }, { onSuccess: onClose })} />
    </>
  )
}

function Note({ date, note, onClose }: { date: string; note: string | null; onClose: () => void }) {
  const save = useDayNote()
  const [text, setText] = useState(note ?? '')
  return (
    <>
      <TextField label="Günün notu" placeholder="Neye çalıştın, nerede zorlandın?" value={text} onChangeText={setText} multiline maxLength={2000} autoFocus />
      <Text variant="small" tone="muted">
        Öğretmenin de görür.
      </Text>
      <Button label="Kaydet" disabled={text === (note ?? '')} loading={save.isPending} onPress={() => save.mutate({ date, text }, { onSuccess: onClose })} />
    </>
  )
}
