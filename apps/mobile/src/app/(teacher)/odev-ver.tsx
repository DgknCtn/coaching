import { useEffect, useMemo, useState } from 'react'
import { BackHandler, Pressable, StyleSheet, View } from 'react-native'
import { Stack, router, useLocalSearchParams } from 'expo-router'

import { continueFrom } from '@iz/shared/homework-continue'
import { localDateString } from '@iz/shared/homework-status'
import { formatDateTr } from '@iz/shared/format'
import { describeUnits } from '@iz/shared/work-range'
import { BookCover } from '@/teacher/book-cover'
import { FlyToWeek } from '@/teacher/fly-to-week'
import { useHomeworkNew, usePublishHomework } from '@/teacher/homework-queries'
import { useStudentDetail } from '@/teacher/student-queries'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { ActionItem, ActionRow } from '@/ui/action-row'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { EmptyState } from '@/ui/empty-state'
import { Footer } from '@/ui/footer'
import { ListGroup } from '@/ui/list-group'
import { ListRow } from '@/ui/list-row'
import { queryFallback } from '@/ui/query-fallback'
import { Screen, ScreenRoot, ScreenScroll } from '@/ui/screen'
import { Sheet } from '@/ui/sheet'
import { Stepper } from '@/ui/stepper'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'

// ÖDEV VER (docs/mobil-ux-plan.md §6.1): kitap → çalışma → gün. Yayınlama ve
// varsayılan teslim günü web ödev ekranıyla aynı (@iz/shared). Yalnız henüz
// verilmemiş çalışmalar seçilebilir.
const STEPS = ['Kitap', 'Çalışma', 'Gün']
const WEEKDAY = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt']
const DUE_SOURCE: Record<string, string> = { flow: 'haftanın kapanışı', session: 'sıradaki ders' }

const nextDays = (n: number) => Array.from({ length: n }, (_, i) => localDateString(new Date(Date.now() + i * 86_400_000)))

type Data = NonNullable<ReturnType<typeof useHomeworkNew>['data']>
type Book = Data['books'][number]

export default function AssignHomework() {
  const { id, ilk } = useLocalSearchParams<{ id: string; ilk?: string }>()
  const q = useHomeworkNew(id)
  const student = useStudentDetail(id).data
  const publish = usePublishHomework()
  const [step, setStep] = useState(0)
  const [bookId, setBookId] = useState<string | null>(null)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [dueDate, setDueDate] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [published, setPublished] = useState(false)
  const d = q.data
  // Sonraki ders varsa o gün, yoksa bir hafta sonrası önerilir.
  const defaultDate = d?.defaultDueAt ? localDateString(new Date(d.defaultDueAt)) : d ? nextDays(8)[7] : null
  const due = dueDate ?? defaultDate
  const dirty = !published && (selected.size > 0 || !!(dueDate || title || note))

  // Android'in geri tuşu önce bir adım geri gider.
  useEffect(() => {
    if (step === 0 || published) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setStep(step - 1)
      return true
    })
    return () => sub.remove()
  }, [step, published])

  const fb = queryFallback(q, { what: 'Ödev bilgileri' })
  if (fb) return <Screen>{fb}</Screen>
  if (!d) return null
  if (!d.term) {
    return (
      <Screen>
        <EmptyState icon={{ ios: 'calendar.badge.exclamationmark', android: 'event_busy' }} title="Aktif dönem yok" description="Ödev verebilmek için önce bir dönem açın (Daha › Dönemler)." />
      </Screen>
    )
  }
  if (d.books.length === 0) {
    return (
      <Screen>
        <EmptyState
          icon={{ ios: 'books.vertical', android: 'menu_book' }}
          title="Öğrencinin aktif kitabı yok"
          description="Bir kitap atayın. Atadığınız kitap bekliyorsa web'deki Kitap planı'ndan Aktif'e alın."
          action={{ label: 'Kitap ata', onPress: () => router.replace({ pathname: '/kitap-ata', params: { id } }) }}
        />
      </Screen>
    )
  }

  const book = d.books.find(b => b.bookId === bookId)
  const units = book?.sections.flatMap(s => s.tests.filter(t => selected.has(t.id)).map(t => ({ id: t.id, sectionTitle: s.title, orderIndex: t.orderIndex }))) ?? []
  const what = book ? describeUnits(units, book.trackingMode) : ''

  if (published && book && due && student?.week) {
    return (
      <Screen>
        <FlyToWeek name={student.student?.full_name ?? 'Öğrenci'} trail={student.week.trail} due={due} title={book.title} what={what} onDone={() => router.back()} />
      </Screen>
    )
  }

  function pick(b: Book, ids: readonly string[] = []) {
    if (b.bookId !== bookId || ids.length) setSelected(new Set(ids))
    setBookId(b.bookId)
    setStep(ids.length ? 2 : 1)
  }

  function submit() {
    if (!book || !due || !d?.term) return
    publish.mutate(
      {
        termId: d.term.id,
        studentId: id!,
        firstWeek: ilk === '1' || undefined,
        dueDate: due,
        // Varsayılan gün seçiliyse saatli son teslim de korunur.
        dueAt: !dueDate && d.defaultDueAt ? d.defaultDueAt : undefined,
        items: units.map(u => ({ student_book_assignment_id: book.assignmentId, book_test_id: u.id })),
        note: note || undefined,
        titleSuffix: title || undefined,
      },
      { onSuccess: () => (student?.week ? setPublished(true) : router.back()) }
    )
  }

  return (
    <ScreenRoot>
      <Stack.Screen options={{ gestureEnabled: !dirty }} />
      <ScreenScroll key={step} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Stepper steps={STEPS} current={step} />
        {step === 0 ? <BookStep d={d} onPick={pick} /> : null}
        {step === 1 && book ? <UnitStep book={book} selected={selected} onChange={setSelected} /> : null}
        {step === 2 && book ? (
          <>
            <Card style={styles.summary}>
              <BookCover subject={book.subject} />
              <View style={styles.flex}>
                <Text style={styles.bold}>{book.title}</Text>
                <Text variant="small" tone="muted">
                  {what}
                </Text>
              </View>
            </Card>
            <DayStep due={due} onChange={setDueDate} hint={defaultDate && !dueDate ? `Önerilen: ${formatDateTr(defaultDate)} (${d.defaultDueAt ? (DUE_SOURCE[d.defaultDueSource ?? ''] ?? 'ana görüşme günü') : 'bir hafta sonra'})` : null} />
            <NoteRow title={title} note={note} onTitle={setTitle} onNote={setNote} />
          </>
        ) : null}
      </ScreenScroll>
      {step > 0 ? (
        <Footer>
          <ActionRow>
            <ActionItem>
              <Button label="Geri" variant="secondary" onPress={() => setStep(step - 1)} />
            </ActionItem>
            <ActionItem>
              {step === 1 ? (
                <Button label={selected.size ? `Devam (${selected.size} seçili)` : 'Çalışma seçin'} disabled={!selected.size} onPress={() => setStep(2)} />
              ) : (
                <Button label={due ? `Yayınla (${selected.size})` : 'Teslim günü seçin'} disabled={!selected.size || !due} loading={publish.isPending} onPress={submit} />
              )}
            </ActionItem>
          </ActionRow>
        </Footer>
      ) : null}
    </ScreenRoot>
  )
}

function BookStep({ d, onPick }: { d: Data; onPick: (b: Book, ids?: readonly string[]) => void }) {
  // Son kullanılan önce; hiç verilmemişler kendi sırasıyla sonda.
  const rank = new Map(d.recent.map((r, i) => [r.bookId, i]))
  const books = [...d.books].sort((a, b) => (rank.get(a.bookId) ?? Infinity) - (rank.get(b.bookId) ?? Infinity) || 0)
  const last = d.recent.map(r => ({ book: d.books.find(b => b.bookId === r.bookId), count: r.lastCount })).find(r => r.book)
  const next = last?.book ? continueFrom(last.book, last.count) : null
  return (
    <>
      {last?.book && next ? (
        <Card style={styles.card}>
          <View style={styles.head}>
            <BookCover subject={last.book.subject} />
            <View style={styles.flex}>
              <Text variant="title">{last.book.title}</Text>
              <Text tone="muted">{next.what}</Text>
            </View>
          </View>
          <Button label="Kaldığı yerden devam et" onPress={() => onPick(last.book!, next.ids)} />
        </Card>
      ) : null}
      <ListGroup title="Kitap seçin">
        {books.map(b => (
          <ListRow
            key={b.bookId}
            leading={<BookCover subject={b.subject} />}
            title={b.title}
            subtitle={b.subject ?? undefined}
            accessibilityLabel={[b.title, b.subject].filter(Boolean).join(', ')}
            onPress={() => onPick(b)}
          />
        ))}
      </ListGroup>
    </>
  )
}

function UnitStep({ book, selected, onChange }: { book: Book; selected: ReadonlySet<string>; onChange: (s: ReadonlySet<string>) => void }) {
  const { c } = useTheme()
  const set = (ids: string[], on: boolean) => {
    const n = new Set(selected)
    for (const id of ids) {
      if (on) n.add(id)
      else n.delete(id)
    }
    onChange(n)
  }
  const sections = book.sections.map(s => ({ ...s, open: s.tests.filter(t => t.state === 'not_assigned') })).filter(s => s.open.length)
  return (
    <>
      <Text variant="title">{book.title}</Text>
      {sections.length === 0 ? <Text tone="muted">Bu kitabın bütün çalışmaları verilmiş.</Text> : null}
      {sections.map(s => {
        const all = s.open.every(t => selected.has(t.id))
        return (
          <Card key={s.id} style={styles.card}>
            <View style={styles.head}>
              <Text style={[styles.flex, styles.bold]}>{s.title}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${s.title}: ${all ? 'seçimi kaldır' : 'hepsini seç'}`}
                style={styles.all}
                hitSlop={8}
                onPress={() =>
                  set(
                    s.open.map(t => t.id),
                    !all
                  )
                }
              >
                <Text variant="small" tone="primary">
                  {all ? 'Seçimi kaldır' : 'Hepsini seç'}
                </Text>
              </Pressable>
            </View>
            <View style={styles.wrap}>
              {s.open.map(t => {
                const on = selected.has(t.id)
                return (
                  <Pressable
                    key={t.id}
                    accessibilityRole="checkbox"
                    accessibilityLabel={t.title}
                    accessibilityState={{ checked: on }}
                    onPress={() => set([t.id], !on)}
                    style={[styles.test, { borderColor: on ? c.primary : c.border, backgroundColor: on ? c.muted : 'transparent' }]}
                  >
                    <Text variant="small" style={on ? { color: c.primary, fontWeight: '600' } : undefined}>
                      {t.title}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          </Card>
        )
      })}
    </>
  )
}

function DayStep({ due, hint, onChange }: { due: string | null; hint: string | null; onChange: (day: string) => void }) {
  const { c } = useTheme()
  const days = useMemo(() => nextDays(15), [])
  return (
    <View style={styles.block}>
      <Text variant="title" accessibilityRole="header">
        Teslim günü
      </Text>
      {hint ? (
        <Text variant="small" tone="muted">
          {hint}
        </Text>
      ) : null}
      <View style={styles.wrap}>
        {days.map(day => {
          const on = day === due
          const weekday = WEEKDAY[new Date(`${day}T12:00:00Z`).getUTCDay()]
          return (
            <Pressable
              key={day}
              accessibilityRole="radio"
              accessibilityLabel={`${weekday} ${formatDateTr(day)}`}
              accessibilityState={{ checked: on }}
              onPress={() => onChange(day)}
              style={[styles.day, { borderColor: on ? c.primary : c.border, backgroundColor: on ? c.muted : 'transparent' }]}
            >
              <Text variant="caption">{weekday}</Text>
              <Text variant="small" style={on ? { color: c.primary, fontWeight: '600' } : undefined}>
                {day.slice(8, 10)}.{day.slice(5, 7)}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

function NoteRow({ title, note, onTitle, onNote }: { title: string; note: string; onTitle: (v: string) => void; onNote: (v: string) => void }) {
  const [open, setOpen] = useState(false)
  const written = [title, note].filter(Boolean).join(' · ')
  return (
    <>
      <ListGroup>
        <ListRow title={written ? 'Açıklama ve not' : 'Açıklama ya da not ekle'} subtitle={written || undefined} onPress={() => setOpen(true)} />
      </ListGroup>
      <Sheet visible={open} onClose={() => setOpen(false)} title="Açıklama ve not">
        <TextField label="Açıklama (isteğe bağlı)" value={title} onChangeText={onTitle} maxLength={120} placeholder="ör. Türev tekrarı" />
        <TextField label="Not (isteğe bağlı)" value={note} onChangeText={onNote} maxLength={1000} multiline placeholder="Öğrenciye iletmek istediğiniz not" />
        <Button label="Tamam" onPress={() => setOpen(false)} />
      </Sheet>
    </>
  )
}

const styles = StyleSheet.create({
  content: { padding: space[5], gap: space[4] },
  block: { gap: space[2] },
  card: { padding: space[4], gap: space[3] },
  summary: { padding: space[4], gap: space[3], flexDirection: 'row', alignItems: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
  all: { minHeight: MIN_TOUCH, justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  test: { minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderRadius: radius.chip, borderCurve: 'continuous', paddingHorizontal: space[2] },
  day: { minWidth: 56, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: radius.chip, borderCurve: 'continuous', padding: space[1] },
})
