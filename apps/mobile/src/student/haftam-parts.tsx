import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { SymbolView } from 'expo-symbols'

import type { HaftamCard, HaftamDay } from '@iz/shared/haftam'
import type { AcademicTask } from '@iz/shared/academic-tasks'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { courseKey } from '@iz/shared/academic-paste'
import { parseQuickTask } from '@iz/shared/academic-tasks'
import { toast } from '@/ui/toast'
import {
  useAddOwnTask,
  useAddPersonal,
  useChecklistItem,
  useDeleteOwnTask,
  useItemNote,
  useTaskMinutes,
  useCompleteCard,
  useDayNote,
  useDeletePersonal,
  useMoveCard,
  useTaskDone,
  useTogglePersonal,
  useUndoCard,
} from './haftam-queries'
import { usePendingWorkIds } from './outbox-sync'
import { useStudent } from './use-student'

// Web Haftam (apps/web/app/(dashboard)/student/haftam/*) ile aynı kurallar:
// tik = kartın kalemleri teslim; onaylanan kart taşınmaz ve geri alınmaz;
// iade "red" değil "Tekrar bak"; sonradan eklenen iş bilgi olarak işaretli.

export const WEEKDAY = ['', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'] as const
export const WEEKDAY_LONG = ['', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'] as const

function Check({ on, disabled, onPress, label }: { on: boolean; disabled?: boolean; onPress: () => void; label: string }) {
  const { c } = useTheme()
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on, disabled: !!disabled }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={[styles.check, { borderColor: on ? c.success : c.border, backgroundColor: on ? c.success : 'transparent', opacity: disabled ? 0.6 : 1 }]}
    >
      {on ? <SymbolView name={{ ios: 'checkmark', android: 'check' }} size={16} tintColor="#FFFFFF" /> : null}
    </Pressable>
  )
}

export function WorkCard({ card, days, currentDate }: { card: HaftamCard; days: HaftamDay[]; currentDate: string | null }) {
  const { c } = useTheme()
  const complete = useCompleteCard()
  const undo = useUndoCard()
  const move = useMoveCard()
  const [picking, setPicking] = useState(false)
  const ids = card.works.map(w => w.id)
  const pendingIds = usePendingWorkIds(useStudent().data?.studentId)
  // Kuyrukta bekleyen kart bitirilmiş görünür; gönderilene kadar geri alınamaz.
  const queued = !card.submitted && ids.some(id => pendingIds.has(id))
  const submitted = card.submitted || queued
  const teacherNote = card.works.find(w => w.teacherNote)?.teacherNote
  const busy = complete.isPending || undo.isPending || move.isPending || queued
  const label = `${card.bookTitle} ${card.unitLabel}`.trim()

  return (
    <View style={[styles.card, { borderColor: c.border, backgroundColor: submitted ? c.muted : c.card }]}>
      <View style={styles.row}>
        <Check
          on={submitted}
          disabled={busy || card.approved}
          label={`${label} tamamlandı`}
          onPress={() => (card.submitted ? undo.mutate(ids) : complete.mutate({ ids, label }))}
        />
        <View style={styles.flex}>
          <Text style={[{ fontWeight: '600' }, submitted && { textDecorationLine: 'line-through', color: c.mutedForeground }]}>
            {card.bookTitle}
          </Text>
          <Text variant="small" tone="muted">
            {[card.sectionTitle, card.unitLabel].filter(Boolean).join(' · ')}
          </Text>
          {queued ? (
            <Text variant="caption" tone="muted" style={{ fontWeight: '600' }}>
              İnternet gelince gönderilecek
            </Text>
          ) : null}
          {card.approved ? (
            <Text variant="caption" tone="success" style={{ fontWeight: '600' }}>
              Öğretmenin onayladı
            </Text>
          ) : null}
        </View>
      </View>

      {card.hasReturned ? (
        <View style={[styles.banner, { borderColor: c.warning }]}>
          <Text variant="small" style={{ fontWeight: '600', color: c.warning }}>
            Tekrar bak
          </Text>
          {teacherNote ? <Text variant="small">{teacherNote}</Text> : null}
        </View>
      ) : null}
      {card.lateAdded && !currentDate ? (
        <Text variant="caption" tone="muted">
          Hafta ortasında eklendi
        </Text>
      ) : null}

      {card.works.length === 1 ? <ItemNote workId={card.works[0].id} note={card.works[0].note} /> : null}

      {!card.approved ? (
        <View style={styles.actions}>
          {card.submitted ? (
            <Button label="Geri al" variant="ghost" disabled={busy} onPress={() => undo.mutate(ids)} />
          ) : null}
          <Button label={currentDate ? 'Günü değiştir' : 'Güne koy'} variant="ghost" disabled={busy} onPress={() => setPicking(p => !p)} />
        </View>
      ) : null}

      {picking ? (
        <View style={styles.dayPicker} accessibilityLabel={`${card.bookTitle} ${card.unitLabel} için gün seç`}>
          {days.map(d => (
            <Pressable
              key={d.date}
              accessibilityRole="button"
              accessibilityState={{ selected: d.date === currentDate }}
              onPress={() => {
                setPicking(false)
                move.mutate({ ids, date: d.date })
              }}
              style={[styles.dayChip, { borderColor: d.date === currentDate ? c.primary : c.border }]}
            >
              <Text variant="small">{WEEKDAY[d.weekday]}</Text>
            </Pressable>
          ))}
          {currentDate ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setPicking(false)
                move.mutate({ ids, date: null })
              }}
              style={[styles.dayChip, { borderColor: c.border }]}
            >
              <Text variant="small">Plandan çıkar</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}

export function TaskRow({ task }: { task: AcademicTask }) {
  const { c } = useTheme()
  const done = useTaskDone()
  const item = useChecklistItem()
  const minutes = useTaskMinutes()
  const remove = useDeleteOwnTask()
  const [add, setAdd] = useState('')
  const isDone = task.status === 'done'
  const own = task.createdByRole === 'student'
  return (
    <View style={[styles.card, { borderColor: c.border, backgroundColor: c.card }]}>
      <View style={styles.row}>
        {task.kind === 'gorev' ? (
          <Check on={isDone} disabled={done.isPending} label={`${task.title} tamamlandı`} onPress={() => done.mutate({ id: task.id, done: !isDone })} />
        ) : null}
        <View style={styles.flex}>
          <Text style={isDone && { textDecorationLine: 'line-through', color: c.mutedForeground }}>{task.title}</Text>
          <Text variant="caption" tone="muted">
            {task.scopeName}
            {own ? ' · kendi çalışman' : ''}
            {task.tracked ? ' · öğretmen takipte' : ''}
          </Text>
        </View>
        {own && !task.tracked ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`${task.title} sil`} hitSlop={8} onPress={() => remove.mutate(task.id)}>
            <SymbolView name={{ ios: 'trash', android: 'delete' }} size={16} tintColor={c.mutedForeground} />
          </Pressable>
        ) : null}
      </View>
      {task.kind === 'checklist'
        ? task.checklist.map(ci => (
            <View key={ci.id} style={[styles.row, styles.indent]}>
              <Check on={ci.done} disabled={item.isPending} label={ci.title} onPress={() => item.mutate({ id: ci.id, done: !ci.done })} />
              <Text variant="small" style={[styles.flex, ci.done && { textDecorationLine: 'line-through', color: c.mutedForeground }]}>
                {ci.title}
              </Text>
            </View>
          ))
        : null}
      {task.kind === 'sure' ? (
        <View style={styles.row}>
          <Text variant="small" style={styles.flex}>
            {task.doneMinutes}
            {task.targetMinutes ? ` / ${task.targetMinutes}` : ''} dk
          </Text>
          <View style={styles.minutes}>
            <TextField label="Eklenecek dakika" value={add} onChangeText={t => setAdd(t.replace(/[^0-9]/g, ''))} keyboardType="number-pad" placeholder="+ dk" maxLength={4} />
          </View>
          <Button
            label="Ekle"
            variant="secondary"
            disabled={!add || minutes.isPending}
            onPress={() => {
              const added = Number(add)
              minutes.mutate({ id: task.id, total: Math.max(0, task.doneMinutes + added), added }, { onSuccess: () => setAdd('') })
            }}
          />
        </View>
      ) : null}
    </View>
  )
}

/** "Çalışma ekle" — web'deki tek satırlık girişle aynı ayrıştırma (parseQuickTask). */
export function OwnTaskInput({ courses }: { courses: { id: string; name: string }[] }) {
  const { c } = useTheme()
  const addTask = useAddOwnTask()
  const [text, setText] = useState('')
  const [scopeId, setScopeId] = useState<string | null>(null)
  if (courses.length === 0) return null
  const key = courseKey(text)
  const matches = courses.filter(c => {
    const k = courseKey(c.name)
    const subject = k.split(' ').slice(-1)[0]
    return key.includes(k) || (subject.length > 3 && key.includes(subject))
  })
  const auto = courses.length === 1 ? courses[0] : matches.length === 1 ? matches[0] : null
  const chosen = scopeId ?? auto?.id ?? null

  function submit() {
    const q = parseQuickTask(text)
    if (!q) return
    if (!chosen) {
      toast.error('Hangi ders için? Ders seçin.')
      return
    }
    addTask.mutate(
      { scopeId: chosen, kind: q.kind, title: q.title, targetMinutes: q.targetMinutes, checklist: q.checklist },
      {
        onSuccess: () => {
          setText('')
          setScopeId(null)
        },
      }
    )
  }

  return (
    <View style={styles.block}>
      <TextField label="Çalışma ekle" value={text} onChangeText={setText} placeholder="Çalışma ekle… (ör. coğrafya okul notlarını tekrar et)" maxLength={300} />
      {text.trim() && courses.length > 1 ? (
        <View style={styles.dayPicker}>
          {courses.map(cs => (
            <Pressable
              key={cs.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: chosen === cs.id }}
              onPress={() => setScopeId(cs.id)}
              style={[styles.dayChip, { borderColor: chosen === cs.id ? c.primary : c.border }]}
            >
              <Text variant="small">{cs.name}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {text.trim() ? <Button label="Havuza ekle" variant="secondary" loading={addTask.isPending} onPress={submit} /> : null}
    </View>
  )
}

function ItemNote({ workId, note }: { workId: string; note: string | null }) {
  const save = useItemNote()
  const [text, setText] = useState(note ?? '')
  const dirty = text !== (note ?? '')
  return (
    <View style={styles.block}>
      <TextField label="Çalışma notu" placeholder="Bu çalışmada neye dikkat ettin? (isteğe bağlı)" value={text} onChangeText={setText} multiline maxLength={2000} />
      {dirty ? <Button label="Notu kaydet" variant="ghost" loading={save.isPending} onPress={() => save.mutate({ id: workId, text })} /> : null}
    </View>
  )
}

export function DayNote({ date, note }: { date: string; note: string | null }) {
  const save = useDayNote()
  const [text, setText] = useState(note ?? '')
  const dirty = text !== (note ?? '')
  return (
    <View style={styles.block}>
      <TextField
        label="Günün notu"
        placeholder="Bugün neye çalıştın, nerede zorlandın? (isteğe bağlı)"
        value={text}
        onChangeText={setText}
        multiline
        maxLength={2000}
      />
      {dirty ? <Button label="Notu kaydet" variant="secondary" loading={save.isPending} onPress={() => save.mutate({ date, text })} /> : null}
    </View>
  )
}

export function PersonalItems({ date, items }: { date: string; items: HaftamDay['personalItems'] }) {
  const { c } = useTheme()
  const add = useAddPersonal()
  const toggle = useTogglePersonal()
  const remove = useDeletePersonal()
  const [title, setTitle] = useState('')
  return (
    <View style={styles.block}>
      <Text variant="small" tone="muted">
        Kişisel alan · yalnız sen görürsün
      </Text>
      {items.map(p => (
        <View key={p.id} style={styles.row}>
          <Check on={p.done} label={p.title} onPress={() => toggle.mutate({ id: p.id, done: !p.done })} />
          <Text style={[styles.flex, p.done && { textDecorationLine: 'line-through', color: c.mutedForeground }]}>{p.title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`${p.title} sil`} hitSlop={8} onPress={() => remove.mutate(p.id)}>
            <SymbolView name={{ ios: 'xmark', android: 'close' }} size={16} tintColor={c.mutedForeground} />
          </Pressable>
        </View>
      ))}
      <View style={styles.row}>
        <View style={styles.flex}>
          <TextField label="Kişisel madde ekle" placeholder="ör. Kurs saat 17:00" value={title} onChangeText={setTitle} maxLength={200} />
        </View>
      </View>
      {title.trim() ? (
        <Button
          label="Ekle"
          variant="secondary"
          loading={add.isPending}
          onPress={() => add.mutate({ date, title }, { onSuccess: () => setTitle('') })}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  block: { gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space[3], gap: space[2] },
  check: { width: 28, height: 28, borderRadius: 8, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  banner: { borderWidth: 1, borderRadius: radius.md, padding: space[2], gap: 2 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: space[2] },
  dayPicker: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  indent: { paddingLeft: space[6] },
  minutes: { width: 110 },
  dayChip: { minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[3], alignItems: 'center', justifyContent: 'center' },
})
