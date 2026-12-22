import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'

import { homeworkOutsideWeek } from '@iz/shared/loaders/student-homework'
import { PACE_BAND_LABEL } from '@iz/shared/weekly-flow'
import { DayNote, OwnTaskInput, PersonalItems, TaskRow, WEEKDAY, WEEKDAY_LONG, WorkCard } from '@/student/haftam-parts'
import { useHaftam } from '@/student/haftam-queries'
import { BatchCard } from '@/student/homework-list'
import { useStudentHomework } from '@/student/homework-queries'
import { OutboxBanner } from '@/student/outbox-banner'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { EmptyState } from '@/ui/empty-state'
import { PullToRefresh } from '@/ui/pull-to-refresh'
import { ScreenRoot, ScreenScroll } from '@/ui/screen'
import { Text } from '@/ui/text'
import { NotificationPrompt } from '@/features/notification-prompt'
import { StudentTips, WelcomeCard } from '@/features/first-run'

// HAFTAM — web /student/haftam ile aynı görünüm (@iz/shared/loaders/haftam).
// Telefonda yedi sütun okunmaz: üstte gün şeridi, altında seçili gün.
// Öğrencinin planı resmi son teslim değildir; ikisi ayrı gösterilir.

export default function Haftam() {
  const { c } = useTheme()
  const q = useHaftam()
  const view = q.data
  const homework = useStudentHomework()
  const outside = homework.data ? homeworkOutsideWeek(homework.data.batches, homework.data.activeFlowId) : []
  const [selected, setSelected] = useState<string | null>(null)

  const refresh = () => Promise.all([q.refetch(), homework.refetch()])

  const content = (() => {
    if (q.isError || (!view && homework.isError)) {
      return (
        <View style={styles.block}>
          <EmptyState
            icon={{ ios: 'wifi.exclamationmark', android: 'wifi_off' }}
            title="Haftan yüklenemedi"
            description="İnternet bağlantını kontrol edip tekrar dene."
          />
          <Button label="Tekrar dene" onPress={() => void refresh()} />
        </View>
      )
    }
    if (q.isPending || (!view && homework.isPending)) return <Text tone="muted">Haftan yükleniyor…</Text>
    if (!view) {
      if (outside.length > 0) return null
      return (
        <EmptyState
          icon={{ ios: 'calendar.badge.clock', android: 'event_upcoming' }}
          title="Şu an açık bir çalışma haftan yok"
          description="Öğretmenin yeni bir çalışma haftası açtığında bu haftanın yükü ve son teslimi burada görünecek."
        />
      )
    }

    const dayDate = selected && view.days.some(d => d.date === selected) ? selected : (view.days.find(d => d.date === view.today)?.date ?? view.days[0]?.date)
    const day = view.days.find(d => d.date === dayDate)

    return (
      <View style={styles.block}>
        <View style={[styles.summary, { backgroundColor: c.card, borderColor: c.border }]}>
          <Text variant="small" tone="muted">
            Resmi son teslim
          </Text>
          <Text variant="lead" style={{ fontWeight: '600' }}>
            {view.dueText}
          </Text>
          <Text>
            {view.delivered}/{view.total} çalışma teslim · {view.remaining} kaldı
          </Text>
          {view.pace ? (
            <Text variant="small" tone={view.pace.band === 'good' ? 'success' : view.pace.band === 'critical' ? 'destructive' : 'muted'}>
              {PACE_BAND_LABEL[view.pace.band]} · günde {Math.ceil(view.pace.requiredPerDay)} çalışma gerekiyor
            </Text>
          ) : null}
          <Text variant="small" tone="muted">
            {view.distribution.phrase}
          </Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
          {view.days.map(d => {
            const on = d.date === dayDate
            const isToday = d.date === view.today
            return (
              <Pressable
                key={d.date}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${WEEKDAY_LONG[d.weekday]}${isToday ? ', bugün' : ''}, ${d.planned} planlı, ${d.delivered} teslim`}
                onPress={() => setSelected(d.date)}
                style={[styles.day, { borderColor: on ? c.primary : c.border, backgroundColor: on ? c.muted : c.card }]}
              >
                <Text variant="small" style={{ fontWeight: '600', color: isToday ? c.primary : c.foreground }}>
                  {WEEKDAY[d.weekday]}
                </Text>
                <Text variant="caption" tone="muted">
                  {d.date.slice(8, 10)}.{d.date.slice(5, 7)}
                </Text>
                <Text variant="caption" tone="muted">
                  {d.delivered}/{d.planned}
                </Text>
              </Pressable>
            )
          })}
        </ScrollView>

        {day ? (
          <View style={styles.block}>
            <Text variant="title" accessibilityRole="header">
              {WEEKDAY_LONG[day.weekday]}
              {day.date === view.today ? ' · bugün' : ''}
            </Text>
            {day.cards.length === 0 && (day.tasks?.length ?? 0) === 0 ? (
              <Text tone="muted">Bu güne henüz çalışma koymadın. Aşağıdaki planlanmamışlardan ekleyebilirsin.</Text>
            ) : null}
            {day.cards.map(card => (
              <WorkCard key={card.key} card={card} days={view.days} currentDate={day.date} />
            ))}
            {(day.tasks ?? []).map(t => (
              <TaskRow key={t.id} task={t} />
            ))}
            <DayNote key={`note-${day.date}`} date={day.date} note={day.dayNote} />
            <PersonalItems date={day.date} items={day.personalItems} />
          </View>
        ) : null}

        <OwnTaskInput courses={view.courses} />
        {view.unplanned.length > 0 || view.poolTasks.length > 0 ? (
          <View style={styles.block}>
            <Text variant="title" accessibilityRole="header">
              Planlanmamışlar
            </Text>
            <Text variant="small" tone="muted">
              Öğretmeninin verdiği, henüz bir güne koymadığın çalışmalar.
            </Text>
            {view.unplanned.map(card => (
              <WorkCard key={card.key} card={card} days={view.days} currentDate={null} />
            ))}
            {view.poolTasks.map(t => (
              <TaskRow key={t.id} task={t} />
            ))}
          </View>
        ) : null}
      </View>
    )
  })()

  return (
    <ScreenRoot>
      <ScreenScroll
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<PullToRefresh onRefresh={refresh} />}
      >
        <Text variant="heading" accessibilityRole="header">
          Haftam
        </Text>
        <OutboxBanner />
        <WelcomeCard name={null} body="Haftalık ödevlerin, kitapların ve Hata Defterin burada. Bitirdikçe işaretle; öğretmenin görür." />
        <StudentTips />
        <NotificationPrompt />
        {content}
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
      </ScreenScroll>
    </ScreenRoot>
  )
}

const styles = StyleSheet.create({
  content: { padding: space[5], gap: space[4] },
  block: { gap: space[3] },
  summary: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[1] },
  strip: { gap: space[2] },
  day: { minHeight: MIN_TOUCH, minWidth: 56, borderWidth: 1, borderRadius: radius.lg, padding: space[2], alignItems: 'center', gap: 2 },
})
