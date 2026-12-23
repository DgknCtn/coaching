import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'

import type { HaftamView } from '@iz/shared/loaders/haftam'
import { homeworkOutsideWeek } from '@iz/shared/loaders/student-homework'
import { widgetDays } from '@iz/shared/student-widget'
import { countWork, dayCount, dayItems, unplannedItems, weekLine, type DayItems } from '@iz/shared/week-day'
import { StudentTips, WelcomeCard } from '@/features/first-run'
import { NotificationPrompt } from '@/features/notification-prompt'
import { AcornCount, AcornFlight } from '@/student/acorn-flight'
import { AddSheet, type AddKind } from '@/student/add-sheet'
import { useDayDone } from '@/student/day-done'
import { DayExtras } from '@/student/day-extras'
import { DayList, type OpenItem } from '@/student/day-list'
import { useHaftam } from '@/student/haftam-queries'
import { BatchCard } from '@/student/homework-list'
import { useStudentHomework } from '@/student/homework-queries'
import { useIntro } from '@/student/intro-card'
import { useDueMistakes } from '@/student/mistake-queries'
import { FocusRunning, FocusSummary } from '@/student/focus'
import { OutboxBanner } from '@/student/outbox-banner'
import { usePendingWorkIds } from '@/student/outbox-sync'
import { PlaceSheet } from '@/student/place-sheet'
import { useStudentProgress } from '@/student/progress-queries'
import { useStudent } from '@/student/use-student'
import { dayName } from '@/student/week-days'
import { TaskSheet, WorkSheet } from '@/student/week-sheets'
import { space } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { Celebration } from '@/ui/celebration'
import { EmptyState } from '@/ui/empty-state'
import { Icon } from '@/ui/icon'
import { IconButton } from '@/ui/icon-button'
import { ListGroup } from '@/ui/list-group'
import { ListRow } from '@/ui/list-row'
import { PullToRefresh } from '@/ui/pull-to-refresh'
import { ScreenRoot, ScreenScroll } from '@/ui/screen'
import { Text } from '@/ui/text'
import { WeekTrail } from '@/ui/week-trail'
import { syncWidget } from '@/widgets/sync'

// HAFTAM (docs/mobil-ux-plan.md §6.2): haftanın izi, yalnız seçili gün, tek
// ana iş. Not, gün, soru sayısı ve geri alma kartın ayrıntı sayfasında;
// ekleme tek "+" düğmesinde. Veri web /student/haftam ile aynı yükleyiciden.
// Öğrencinin planı resmi son teslim değildir; ikisi ayrı gösterilir.

type Open = OpenItem | { kind: 'place' } | { kind: 'add'; initial?: AddKind }

export default function Haftam() {
  const student = useStudent().data
  const week = useHaftam()
  const homework = useStudentHomework()
  const progress = useStudentProgress()
  const due = useDueMistakes()
  const pending = usePendingWorkIds(student?.studentId)
  const intro = useIntro(progress.data?.acorns)
  const [selected, setSelected] = useState<string | null>(null)
  const [open, setOpen] = useState<Open | null>(null)

  const view = week.data
  const done = useDayDone({ view, pending, streak: progress.data?.streak ?? null, studentId: student?.studentId, waiting: open !== null })
  const streak = progress.data?.streak?.current ?? null
  useEffect(() => {
    if (!view) return
    const trail = view.trail.map(d => (d.date === view.today ? { ...d, ...dayCount(dayItems(view, d.date, pending)) } : d))
    syncWidget(widgetDays({ trail, today: view.today, waiting: countWork(unplannedItems(view, pending)), streak }))
  }, [view, pending, streak])
  const outside = homework.data ? homeworkOutsideWeek(homework.data.batches, homework.data.activeFlowId) : []
  const day = view ? (view.days.find(d => d.date === selected) ?? view.days.find(d => d.date === view.today) ?? view.days[0]) : undefined
  const refresh = () => Promise.all([week.refetch(), homework.refetch(), progress.refetch(), due.refetch()])
  const close = () => setOpen(null)

  return (
    <ScreenRoot>
      <AcornFlight>
        <ScreenScroll contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={<PullToRefresh onRefresh={refresh} />}>
          <View style={styles.head}>
            <View style={styles.flex}>
              {view ? (
                <Text variant="small" tone="muted">
                  {/^Son teslim/.test(view.dueText) ? view.dueText : `Son teslim: ${view.dueText}`}
                </Text>
              ) : null}
              <Text variant="heading" accessibilityRole="header">
                {view ? 'Haftanın izi' : 'Haftam'}
              </Text>
            </View>
            {progress.data ? <AcornCount value={progress.data.acorns} onPress={() => router.push('/profil')} /> : null}
          </View>
          <OutboxBanner />
          <FocusRunning />
          {intro === 'welcome' ? (
            <WelcomeCard name={student?.fullName?.split(' ')[0] ?? null} body="Haftalık ödevlerin, kitapların ve Hata Defterin burada. Bitirdikçe işaretle; öğretmenin görür." />
          ) : null}

          {week.isError || (!view && homework.isError) ? (
            <View style={styles.block}>
              <EmptyState icon={{ ios: 'wifi.exclamationmark', android: 'wifi_off' }} title="Haftan yüklenemedi" description="İnternet bağlantını kontrol edip tekrar dene." />
              <Button label="Tekrar dene" onPress={() => void refresh()} />
            </View>
          ) : week.isPending || (!view && homework.isPending) ? (
            <Text tone="muted">Haftan yükleniyor…</Text>
          ) : view && day ? (
            <>
              <Card style={styles.trail}>
                <WeekTrail days={view.trail} today={view.today} selected={day.date} onSelect={setSelected} />
                <Text variant="small" tone="muted">
                  {weekLine(view, pending)}
                </Text>
              </Card>
              <Day view={view} date={day.date} pending={pending} firstTime={progress.data?.acorns === 0} onOpen={setOpen} onDone={done.workDone} />
              <DayExtras day={day} onEditNote={() => setOpen({ kind: 'add', initial: 'note' })} />
            </>
          ) : outside.length === 0 ? (
            <EmptyState
              icon={{ ios: 'calendar.badge.clock', android: 'event_upcoming' }}
              title="Şu an açık bir çalışma haftan yok"
              description="Öğretmenin yeni bir çalışma haftası açtığında bu haftanın yükü ve son teslimi burada görünecek."
            />
          ) : null}

          <OneLiners unplanned={view ? countWork(unplannedItems(view, pending)) : 0} mistakes={due.data ?? 0} onPlace={() => setOpen({ kind: 'place' })} />

          {/* Hafta açılmadan verilen ödev de burada (web-ux-plan O1). */}
          {outside.length > 0 ? (
            <View style={styles.block}>
              <Text variant="title" accessibilityRole="header">
                Haftaya bağlı olmayan ödevler
              </Text>
              {outside.map(b => (
                <BatchCard key={b.id} batch={b} />
              ))}
            </View>
          ) : null}
          <FocusSummary />
          {intro === 'tips' ? <StudentTips /> : null}
          {intro === 'push' ? <NotificationPrompt /> : null}
        </ScreenScroll>
      </AcornFlight>

      {view && day ? (
        <>
          <WorkSheet {...findWork(view, open)} days={view.days} today={view.today} onClose={close} onDone={done.workDone} />
          <TaskSheet task={findTask(view, open)} days={view.days} today={view.today} onClose={close} onDone={done.workDone} />
          <PlaceSheet visible={open?.kind === 'place'} {...unplannedItems(view, pending)} days={view.days} today={view.today} onClose={close} />
          <AddSheet
            visible={open?.kind === 'add'}
            initial={open?.kind === 'add' ? open.initial : undefined}
            day={day}
            today={view.today}
            // Geçmiş güne çalışma konmaz; not ve kendine madde yazılabilir.
            courses={day.date >= view.today ? view.courses : []}
            onClose={close}
          />
        </>
      ) : null}
      {view ? (
        <Celebration visible={done.visible} title={done.title} message={done.message} onClose={done.close}>
          <WeekTrail days={view.trail} today={view.today} tone="onBrand" />
        </Celebration>
      ) : null}
    </ScreenRoot>
  )
}

function Day({ view, date, pending, firstTime, onOpen, onDone }: { view: HaftamView; date: string; pending: ReadonlySet<string>; firstTime: boolean; onOpen: (o: Open) => void; onDone: () => void }) {
  const day = view.days.find(d => d.date === date)!
  const isToday = date === view.today
  const own = dayItems(view, date, pending)
  const count = dayCount(own)
  // Bugüne iş konmadıysa sıradaki iş günsüzlerden gelir: ilk çalışma, plan
  // yapmayan öğrenciye de bir dokunuş uzakta (mobil-ux-plan §11, U3).
  const unplanned = unplannedItems(view, pending)
  const suggest = isToday && day.cards.length + (day.tasks?.length ?? 0) === 0 && countWork(unplanned) > 0
  const items: DayItems = suggest ? { ...own, open: { cards: unplanned.cards.slice(0, 1), tasks: unplanned.cards.length > 0 ? [] : unplanned.tasks.slice(0, 1) } } : own

  const empty = suggest
    ? 'Bugüne iş koymadın. Sıradaki işin bu:'
    : count.total > 0
      ? null
      : date < view.today
        ? 'Bu günde planlı çalışman yoktu.'
        : isToday
          ? 'Bugün için planlı çalışman yok.'
          : 'Bu güne henüz çalışma koymadın.'
  return (
    <View style={styles.block}>
      <View style={styles.dayHead}>
        <Text variant="title" accessibilityRole="header" style={styles.flex}>
          {dayName(day, view.today)}
        </Text>
        {!suggest && count.total > 0 ? (
          <Text tone="muted" style={styles.count} accessibilityLabel={`${count.total} çalışma, ${count.done} tamam`}>
            {`${count.done}/${count.total}`}
          </Text>
        ) : null}
        <IconButton filled icon={{ ios: 'plus', android: 'add' }} label={`${dayName(day, view.today)} için çalışma, madde ya da not ekle`} onPress={() => onOpen({ kind: 'add' })} />
      </View>
      {empty ? <Text tone="muted">{empty}</Text> : null}
      <DayList
        items={items}
        hint={
          firstTime ? (
            <Text variant="small" tone="muted">
              Bitince daireye dokun; öğretmenin görür.
            </Text>
          ) : null
        }
        onOpen={onOpen}
        onDone={onDone}
      />
    </View>
  )
}

/** Bekleyen iki şey, birer satır. Yoksa hiç çizilmez. */
function OneLiners({ unplanned, mistakes, onPlace }: { unplanned: number; mistakes: number; onPlace: () => void }) {
  if (unplanned + mistakes === 0) return null
  return (
    <ListGroup>
      {unplanned > 0 ? (
        <ListRow title={`Planlanmamış ${unplanned} çalışma`} subtitle="Güne yerleştir" leading={<Icon name={{ ios: 'calendar.badge.plus', android: 'edit_calendar' }} size={22} color="primary" />} onPress={onPlace} />
      ) : null}
      {mistakes > 0 ? (
        <ListRow
          title={`Tekrar günü gelen ${mistakes} hata`}
          subtitle="Tekrara başla"
          leading={<Icon name={{ ios: 'arrow.trianglehead.2.clockwise', android: 'autorenew' }} size={22} color="primary" />}
          onPress={() => router.push('/hata-tekrar')}
        />
      ) : null}
    </ListGroup>
  )
}

/** Açık sayfanın işi, görünümün son hâlinden: gün değişince sayfa da güncel kalır. */
function findWork(view: HaftamView, open: Open | null) {
  const has = (cards: HaftamView['unplanned']) => cards.find(c => open?.kind === 'work' && c.works.some(w => w.id === open.id)) ?? null
  for (const d of view.days) {
    const card = has(d.cards)
    if (card) return { card, currentDate: d.date }
  }
  return { card: has(view.unplanned), currentDate: null }
}

const findTask = (view: HaftamView, open: Open | null) =>
  open?.kind === 'task' ? ([...view.days.flatMap(d => d.tasks ?? []), ...view.poolTasks].find(t => t.id === open.id) ?? null) : null

const styles = StyleSheet.create({
  content: { padding: space[5], gap: space[4] },
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  trail: { gap: space[3] },
  block: { gap: space[3] },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  count: { fontWeight: '600', fontVariant: ['tabular-nums'] },
})
