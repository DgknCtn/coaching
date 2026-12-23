import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'

import { knownExamCountdown } from '@iz/shared/exam-dates'
import type { StudentProgress } from '@iz/shared/loaders/student-progress'
import { unreadCount, useInbox } from '@/features/inbox'
import { useStudentProgress } from '@/student/progress-queries'
import { useStudent } from '@/student/use-student'
import { space } from '@/theme/tokens'
import { Acorn } from '@/ui/acorn'
import { Card } from '@/ui/card'
import { ListGroup } from '@/ui/list-group'
import { ListRow } from '@/ui/list-row'
import { queryFallback } from '@/ui/query-fallback'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { WeeksChart } from '@/ui/weeks-chart'

// BEN (docs/mobil-ux-plan.md §6.2): öğrencinin izi ve emeği. Hesap ayarları
// ayrı sayfada (/hesap).
export default function Me() {
  const student = useStudent().data
  const progress = useStudentProgress()
  const unread = unreadCount(useInbox().data)
  const exam = knownExamCountdown(student?.examType)

  return (
    <Screen>
      <View>
        <Text variant="heading" accessibilityRole="header">
          {student?.fullName ?? 'Ben'}
        </Text>
        {exam ? <Text tone="muted">{exam.days === 0 ? `${exam.label} bugün` : `${exam.label} · ${exam.days} gün kaldı`}</Text> : null}
      </View>
      {progress.data ? <Trail progress={progress.data} /> : queryFallback(progress, { what: 'İzin', sen: true })}
      <ListGroup>
        <ListRow title="Bildirimler" subtitle={unread ? `${unread} yeni` : undefined} onPress={() => router.push('/bildirimler' as never)} />
        <ListRow title="Hesap ve ayarlar" subtitle="İpuçları, biyometrik kilit, çıkış" onPress={() => router.push('/hesap' as never)} />
      </ListGroup>
    </Screen>
  )
}

function Trail({ progress: { streak, acorns, weeks } }: { progress: StudentProgress }) {
  if (acorns === 0) {
    return (
      <Card>
        <Text>İlk çalışmanı bitirince izin burada başlar.</Text>
      </Card>
    )
  }
  return (
    <Card style={styles.card}>
      <View>
        <Text variant="title">{streak.current > 0 ? `${streak.current} günlük iz` : 'Yeni bir iz başlıyor'}</Text>
        {streak.longest > 0 ? <Text tone="muted">En uzun izin {streak.longest} gün</Text> : null}
      </View>
      <View style={styles.acorns}>
        <Acorn size={24} />
        <Text style={styles.bold}>{acorns} palamut</Text>
      </View>
      <WeeksChart counts={weeks.map(w => w.delivered)} />
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: space[4] },
  acorns: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  bold: { fontWeight: '600' },
})

/** Grafik ilk görünüşte bir kez dolar (§7). */
