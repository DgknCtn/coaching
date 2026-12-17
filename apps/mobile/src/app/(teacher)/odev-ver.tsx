import { useMemo, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'

import { localDateString } from '@iz/shared/homework-status'
import { formatDateTr } from '@iz/shared/format'
import { useHomeworkNew, usePublishHomework } from '@/teacher/homework-queries'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Chips } from '@/ui/chips'
import { EmptyState } from '@/ui/empty-state'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// ÖDEV VER — web ödev ekranıyla aynı yayınlama (@iz/shared/services/
// teacher-homework) ve aynı varsayılan teslim kuralı. Yalnız henüz
// verilmemiş testler seçilebilir.
const WEEKDAY = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt']

function nextDays(n: number): string[] {
  const out: string[] = []
  const d = new Date()
  for (let i = 0; i < n; i++) {
    out.push(localDateString(new Date(d.getTime() + i * 86_400_000)))
  }
  return out
}

export default function AssignHomework() {
  const { c } = useTheme()
  const { id } = useLocalSearchParams<{ id: string }>()
  const q = useHomeworkNew(id)
  const publish = usePublishHomework()
  const [bookId, setBookId] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [dueDate, setDueDate] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const d = q.data
  const book = d?.books.find(b => b.bookId === (bookId ?? d.books[0]?.bookId))
  const defaultDate = d?.defaultDueAt ? localDateString(new Date(d.defaultDueAt)) : null
  const due = dueDate ?? defaultDate
  const days = useMemo(() => nextDays(15), [])

  const back = (
    <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12}>
      <Text tone="primary">‹ Öğrenci</Text>
    </Pressable>
  )
  const fb = queryFallback(q, { what: 'Ödev bilgileri' })
  if (fb) return <Screen>{back}{fb}</Screen>
  if (!d) return <Screen>{back}<Text tone="muted">Bilgiler yüklenemedi.</Text></Screen>
  if (!d.term) {
    return (
      <Screen>
        {back}
        <EmptyState icon={{ ios: 'calendar.badge.exclamationmark', android: 'event_busy' }} title="Aktif dönem yok" description="Ödev verebilmek için önce bir dönem açın (Daha › Dönemler)." />
      </Screen>
    )
  }
  if (d.books.length === 0) {
    return (
      <Screen>
        {back}
        <EmptyState icon={{ ios: 'books.vertical', android: 'menu_book' }} title="Öğrenciye atanmış kitap yok" description="Önce öğrenciye bir kitap atayın." />
      </Screen>
    )
  }

  const toggle = (testId: string) =>
    setSelected(prev => {
      const n = new Set(prev)
      if (n.has(testId)) n.delete(testId)
      else n.add(testId)
      return n
    })

  function submit() {
    if (!book || !due || !d?.term) return
    const items = book.sections.flatMap(s => s.tests.filter(t => selected.has(t.id)).map(t => ({ student_book_assignment_id: book.assignmentId, book_test_id: t.id })))
    publish.mutate(
      {
        termId: d.term.id,
        studentId: id!,
        dueDate: due,
        // Varsayılan gün seçiliyse saatli son teslim de korunur.
        dueAt: !dueDate && d.defaultDueAt ? d.defaultDueAt : undefined,
        items,
        note: note || undefined,
        titleSuffix: title || undefined,
      },
      { onSuccess: () => router.back() }
    )
  }

  return (
    <Screen>
      {back}
      <Text variant="heading" accessibilityRole="header">
        Ödev ver
      </Text>
      <Chips
        label="Kitap"
        options={d.books.map(b => ({ value: b.bookId, label: b.title }))}
        value={book?.bookId ?? null}
        onChange={v => {
          setBookId(v)
          setSelected(new Set())
        }}
      />
      {book?.sections.map(s => {
        const open = s.tests.filter(t => t.state === 'not_assigned')
        if (open.length === 0) return null
        const all = open.every(t => selected.has(t.id))
        return (
          <View key={s.id} style={[styles.card, { borderColor: c.border, backgroundColor: c.card }]}>
            <View style={styles.head}>
              <Text style={[styles.flex, { fontWeight: '600' }]}>{s.title}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  setSelected(prev => {
                    const n = new Set(prev)
                    open.forEach(t => (all ? n.delete(t.id) : n.add(t.id)))
                    return n
                  })
                }
                hitSlop={8}
              >
                <Text variant="small" tone="primary">
                  {all ? 'Seçimi kaldır' : 'Hepsini seç'}
                </Text>
              </Pressable>
            </View>
            <View style={styles.tests}>
              {open.map(t => {
                const on = selected.has(t.id)
                return (
                  <Pressable
                    key={t.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    onPress={() => toggle(t.id)}
                    style={[styles.test, { borderColor: on ? c.primary : c.border, backgroundColor: on ? c.muted : 'transparent' }]}
                  >
                    <Text variant="small" style={on ? { color: c.primary, fontWeight: '600' } : undefined}>
                      {t.title}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          </View>
        )
      })}

      <View style={styles.block}>
        <Text variant="small" style={{ fontWeight: '600' }}>
          Teslim günü
        </Text>
        {defaultDate && !dueDate ? (
          <Text variant="caption" tone="muted">
            Önerilen: {formatDateTr(defaultDate)} ({d.defaultDueSource === 'flow' ? 'haftanın kapanışı' : d.defaultDueSource === 'session' ? 'sıradaki ders' : 'ana görüşme günü'})
          </Text>
        ) : null}
        <View style={styles.tests}>
          {days.map(day => {
            const on = day === due
            return (
              <Pressable
                key={day}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => setDueDate(day)}
                style={[styles.day, { borderColor: on ? c.primary : c.border, backgroundColor: on ? c.muted : 'transparent' }]}
              >
                <Text variant="caption">{WEEKDAY[new Date(`${day}T12:00:00Z`).getUTCDay()]}</Text>
                <Text variant="small" style={on ? { color: c.primary, fontWeight: '600' } : undefined}>
                  {day.slice(8, 10)}.{day.slice(5, 7)}
                </Text>
              </Pressable>
            )
          })}
        </View>
      </View>
      <TextField label="Açıklama (isteğe bağlı)" value={title} onChangeText={setTitle} maxLength={120} placeholder="ör. Türev tekrarı" />
      <TextField label="Not (isteğe bağlı)" value={note} onChangeText={setNote} maxLength={1000} multiline placeholder="Öğrenciye iletmek istediğiniz not" />
      <Button
        // Pasifken nedeni düğmenin kendisi söyler (yeni öğrencide önerilen gün
        // yok; düğme sebepsiz soluk kalıyordu).
        label={selected.size === 0 ? 'Çalışma seçin' : !due ? 'Teslim günü seçin' : `${selected.size} çalışmayı yayınla`}
        disabled={selected.size === 0 || !due}
        loading={publish.isPending}
        onPress={submit}
      />
    </Screen>
  )
}

const styles = StyleSheet.create({
  block: { gap: space[2] },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space[3], gap: space[2] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  flex: { flex: 1 },
  tests: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  test: { minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[2] },
  day: { minWidth: 56, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: radius.md, padding: space[1] },
})
