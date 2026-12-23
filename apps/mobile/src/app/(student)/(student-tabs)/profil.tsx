import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import Animated, { cubicBezier } from 'react-native-reanimated'

import { knownExamCountdown } from '@iz/shared/exam-dates'
import type { StudentProgress } from '@iz/shared/loaders/student-progress'
import { unreadCount, useInbox } from '@/features/inbox'
import { useStudentProgress } from '@/student/progress-queries'
import { useStudent } from '@/student/use-student'
import { space } from '@/theme/tokens'
import { Acorn } from '@/ui/acorn'
import { Card } from '@/ui/card'
import { BarChart } from '@/ui/chart'
import { ListGroup } from '@/ui/list-group'
import { ListRow } from '@/ui/list-row'
import { useReducedMotion } from '@/ui/motion'
import { queryFallback } from '@/ui/query-fallback'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'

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
  const [width, setWidth] = useState(0)
  const reduced = useReducedMotion()
  if (acorns === 0) {
    return (
      <Card>
        <Text>İlk çalışmanı bitirince izin burada başlar.</Text>
      </Card>
    )
  }
  const counts = weeks.map(w => w.delivered)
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
      <View style={styles.chart} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
        <Text variant="small" tone="muted">
          Son 8 haftada biten çalışma
        </Text>
        <Animated.View style={!reduced && width > 0 ? GROW : undefined}>
          <BarChart values={counts} width={width || 240} height={96} label={`Son 8 haftada biten çalışma: ${counts.join(', ')}`} />
        </Animated.View>
        <Text variant="small" style={styles.bold}>
          Bu hafta {counts.at(-1)} çalışma
        </Text>
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: space[4] },
  acorns: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  bold: { fontWeight: '600' },
  chart: { gap: space[2] },
})

/** Grafik ilk görünüşte bir kez dolar (§7). */
const GROW = {
  transformOrigin: 'bottom',
  animationName: { from: { transform: [{ scaleY: 0.05 }] }, to: { transform: [{ scaleY: 1 }] } },
  animationDuration: 500,
  animationTimingFunction: cubicBezier(0.23, 1, 0.32, 1),
} as const
