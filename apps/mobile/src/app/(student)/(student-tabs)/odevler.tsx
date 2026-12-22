import { StyleSheet, View } from 'react-native'

import { organizeStudentHomework } from '@iz/shared/loaders/student-homework'
import { BatchCard, PastDebt } from '@/student/homework-list'
import { CheckInCard } from '@/student/check-in-card'
import { useOpenCheckIn, useStudentHomework } from '@/student/homework-queries'
import { OutboxBanner } from '@/student/outbox-banner'
import { useStudent } from '@/student/use-student'
import { space } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { EmptyState } from '@/ui/empty-state'
import { PullToRefresh } from '@/ui/pull-to-refresh'
import { ScreenRoot, ScreenScroll } from '@/ui/screen'
import { Text } from '@/ui/text'

// ÖDEVLERİM — web /student ile aynı veri ve bölümleme
// (@iz/shared/loaders/student-homework): güncel hafta üstte, geçmiş borç
// kapalı blokta.
export default function Homework() {
  const student = useStudent()
  const homework = useStudentHomework()
  const checkIn = useOpenCheckIn()

  const body = (() => {
    if (student.isError || homework.isError) {
      return (
        <View style={styles.block}>
          <EmptyState
            icon={{ ios: 'wifi.exclamationmark', android: 'wifi_off' }}
            title="Ödevler yüklenemedi"
            description="İnternet bağlantını kontrol edip tekrar dene."
          />
          <Button label="Tekrar dene" onPress={() => void homework.refetch()} />
        </View>
      )
    }
    if (!homework.data) {
      return <Text tone="muted" accessibilityLiveRegion="polite">Ödevler yükleniyor…</Text>
    }
    const o = organizeStudentHomework(homework.data.batches, homework.data.activeFlowId)
    if (o.current.sections.length === 0 && o.past.sections.length === 0) {
      return (
        <EmptyState
          icon={{ ios: 'checkmark.seal', android: 'verified' }}
          title="Şu an ödevin yok"
          description="Öğretmenin yeni ödev verdiğinde burada görünecek."
        />
      )
    }
    return (
      <View style={styles.block}>
        {o.subtitle ? <Text tone="muted">{o.subtitle}</Text> : null}
        {o.current.sections.map(s => s.items.map(b => <BatchCard key={b.id} batch={b} />))}
        {o.past.sections.length > 0 ? (
          <PastDebt count={o.pastOpenCount}>
            {o.past.sections.map(s => s.items.map(b => <BatchCard key={b.id} batch={b} />))}
          </PastDebt>
        ) : null}
      </View>
    )
  })()

  return (
    <ScreenRoot>
      <ScreenScroll
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<PullToRefresh onRefresh={() => Promise.all([homework.refetch(), checkIn.refetch()])} />}
      >
        <Text variant="heading" accessibilityRole="header">
          Ödevlerim
        </Text>
        {/* "Bitirdim" çevrimdışı kuyruğa girer; bant burada da görünsün. */}
        <OutboxBanner />
        {checkIn.data ? <CheckInCard checkInId={checkIn.data.id} /> : null}
        {body}
      </ScreenScroll>
    </ScreenRoot>
  )
}

const styles = StyleSheet.create({
  content: { padding: space[5], gap: space[4] },
  block: { gap: space[4] },
})
