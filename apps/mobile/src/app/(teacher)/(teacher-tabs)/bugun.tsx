import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'

import { formatDateTr } from '@iz/shared/format'
import type { RosterRow } from '@iz/shared/loaders/teacher-today'
import { teacherFocus } from '@iz/shared/teacher-focus'
import { useAuth } from '@/auth/session'
import { SetupChecklist, WelcomeCard } from '@/features/first-run'
import { unreadCount, useInbox } from '@/features/inbox'
import { NotificationPrompt } from '@/features/notification-prompt'
import { useMarkNoteSeen, useTeacherToday } from '@/teacher/today-queries'
import { radius, space, useTheme } from '@/theme/tokens'
import { useLargeText } from '@/ui/action-row'
import { Avatar } from '@/ui/avatar'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { EmptyState } from '@/ui/empty-state'
import { Fab, FAB_SPACE } from '@/ui/fab'
import { FocusCard } from '@/ui/focus-card'
import { IconButton } from '@/ui/icon-button'
import { ListGroup } from '@/ui/list-group'
import { ListRow } from '@/ui/list-row'
import { Mascot } from '@/ui/mascot'
import { ProgressRing } from '@/ui/progress'
import { PullToRefresh } from '@/ui/pull-to-refresh'
import { queryFallback } from '@/ui/query-fallback'
import { ScreenRoot, ScreenScroll } from '@/ui/screen'
import { Text } from '@/ui/text'

// BUGÜN (docs/mobil-ux-plan.md §6.1): tek ana iş, kim nerede, bugünün
// dersleri. Veri web /teacher ile aynı kaynaktan (@iz/shared/loaders/
// teacher-today). "Gördüm" bir görev değil, liste temizlemedir.
const ROWS = 5
const FACES = 4
const time = (iso: string) => new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
const kindName = (kind: string | null) => (kind === 'ders' ? 'Ders' : 'Koçluk')
const openStudent = (id: string) => router.push({ pathname: '/ogrenci', params: { id } })

type TodayData = NonNullable<ReturnType<typeof useTeacherToday>['data']>

export default function Today() {
  const { c } = useTheme()
  const { state } = useAuth()
  const q = useTeacherToday()
  const unread = unreadCount(useInbox().data)
  const d = q.data
  const first = state.status === 'signedIn' ? state.profile.fullName?.split(' ')[0] : null
  const dateLabel = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())

  return (
    <ScreenRoot>
      <ScreenScroll contentContainerStyle={styles.content} refreshControl={<PullToRefresh onRefresh={() => q.refetch()} />}>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text variant="small" tone="muted">
              {dateLabel}
            </Text>
            <Text variant="heading" accessibilityRole="header">
              {first ? `Merhaba ${first}` : 'Bugün'}
            </Text>
          </View>
          <View>
            <IconButton icon={{ ios: 'bell', android: 'notifications' }} label={unread ? `Bildirimler, ${unread} yeni` : 'Bildirimler'} onPress={() => router.push('/bildirimler' as never)} />
            {unread ? <View pointerEvents="none" style={[styles.dot, { backgroundColor: c.primary, borderColor: c.background }]} /> : null}
          </View>
        </View>
        {!d ? (
          queryFallback(q, { what: 'Bugün' })
        ) : d.studentCount === 0 ? (
          <>
            <WelcomeCard name={first ?? null} body="Öğrencilerinizin bugünkü durumu, onay bekleyen ödevler ve görüşmeleriniz burada. Aşağıdaki adımlarla kurulumu tamamlayın." />
            <SetupChecklist />
            <EmptyState
              icon={{ ios: 'person.badge.plus', android: 'person_add' }}
              mascot="wave"
              title="Henüz öğrenciniz yok"
              description="İlk öğrencinizi ekleyin; ödevleri buradan verip onaylayabilirsiniz."
              action={{ label: 'Öğrenci ekle', onPress: () => router.push('/ogrenci-duzenle') }}
            />
          </>
        ) : (
          <>
            <Focus d={d} />
            <Roster rows={d.roster} />
            <Sessions rows={d.sessions} />
            <DayNotes notes={d.notes.filter(n => !n.seen)} />
            <SetupChecklist />
            <NotificationPrompt />
          </>
        )}
      </ScreenScroll>
      {d && d.studentCount > 0 ? <Fab label="Ödev ver" icon={{ ios: 'plus', android: 'add' }} onPress={() => router.push('/ogrenciler?hedef=odev')} /> : null}
    </ScreenRoot>
  )
}

function Focus({ d }: { d: TodayData }) {
  const { c } = useTheme()
  const focus = teacherFocus(d)
  if (focus.kind === 'approvals') {
    const names = d.approvals.map(a => a.name)
    const rest = names.length - 2
    return (
      <FocusCard
        value={String(d.approvalCount)}
        title="çalışma onayınızı bekliyor"
        description={rest > 0 ? `${names[0]}, ${names[1]} ve ${rest} öğrenci daha` : names.join(' ve ')}
        action={{ label: 'Onayla', onPress: () => router.push('/onaylar') }}
      >
        <View style={styles.faces}>
          {names.slice(0, FACES).map((n, i) => (
            <View key={d.approvals[i].studentId} style={[styles.face, i > 0 && styles.overlap, { borderColor: c.celebrate }]}>
              <Avatar name={n} size={36} />
            </View>
          ))}
        </View>
      </FocusCard>
    )
  }
  if (focus.kind === 'session') {
    const s = focus.session
    return <FocusCard value={time(s.at)} title={`${s.studentName} ile ${s.kind === 'ders' ? 'ders' : 'görüşme'}`} action={{ label: 'Öğrenciye bak', onPress: () => openStudent(s.studentId) }} />
  }
  if (focus.kind === 'behind') {
    const s = focus.student
    return <FocusCard title={s.name} description={s.reason} action={{ label: 'Öğrenciye bak', onPress: () => openStudent(s.studentId) }} />
  }
  return (
    <Card style={styles.calm}>
      <Mascot pose="sleep" height={110} />
      <Text variant="title">Bugün her şey yolunda</Text>
    </Card>
  )
}

function Roster({ rows }: { rows: RosterRow[] }) {
  return (
    <ListGroup title="Kim nerede?">
      {rows.slice(0, ROWS).map(r => (
        <ListRow
          key={r.studentId}
          title={r.name}
          subtitle={r.reason}
          accessibilityLabel={`${r.name}. ${r.reason}.${r.percent === null ? '' : ` Bu hafta %${Math.round(r.percent)} teslim edildi.`}`}
          leading={<Avatar name={r.name} />}
          trailing={r.percent === null ? undefined : <ProgressRing size={44} stroke={5} value={r.percent / 100} label={`%${Math.round(r.percent)}`} center={String(Math.round(r.percent))} />}
          arrow={null}
          onPress={() => openStudent(r.studentId)}
        />
      ))}
      {rows.length > ROWS ? <ListRow title={`Bütün öğrenciler (${rows.length})`} onPress={() => router.push('/ogrenciler')} /> : null}
    </ListGroup>
  )
}

function Sessions({ rows }: { rows: TodayData['sessions'] }) {
  const large = useLargeText()
  if (!rows?.length) return <Text tone="muted">{rows ? 'Bugün planlı ders yok.' : 'Dersler şu an alınamadı.'}</Text>
  return (
    <ListGroup title="Bugünün dersleri">
      {rows.map(s => (
        <ListRow
          key={s.id}
          title={s.studentName}
          subtitle={large ? `${time(s.at)} · ${kindName(s.kind)}` : kindName(s.kind)}
          accessibilityLabel={`${time(s.at)}, ${s.studentName}, ${kindName(s.kind)}`}
          leading={large ? undefined : <Text style={styles.time}>{time(s.at)}</Text>}
          onPress={() => openStudent(s.studentId)}
        />
      ))}
    </ListGroup>
  )
}

function DayNotes({ notes }: { notes: TodayData['notes'] }) {
  const seen = useMarkNoteSeen()
  if (notes.length === 0) return null
  return (
    <ListGroup title="Öğrencilerin gün notları">
      {notes.map(n => (
        <View key={n.id} style={styles.note}>
          <Text variant="small" tone="muted">
            {n.studentName} · {formatDateTr(n.date)}
          </Text>
          <Text>{n.text}</Text>
          <View style={styles.start}>
            <Button label="Gördüm" variant="ghost" onPress={() => seen.mutate(n.id)} />
          </View>
        </View>
      ))}
    </ListGroup>
  )
}

const styles = StyleSheet.create({
  content: { padding: space[5], gap: space[4], paddingBottom: FAB_SPACE },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  flex: { flex: 1 },
  dot: { position: 'absolute', top: 9, right: 9, width: 11, height: 11, borderWidth: 2, borderRadius: radius.full },
  faces: { flexDirection: 'row' },
  face: { borderWidth: 2, borderRadius: radius.full },
  overlap: { marginLeft: -10 },
  calm: { alignItems: 'center', gap: space[2], padding: space[5] },
  time: { fontWeight: '600', fontVariant: ['tabular-nums'] },
  note: { gap: space[1], paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[1] },
  start: { alignItems: 'flex-start', marginLeft: -space[3] },
})
