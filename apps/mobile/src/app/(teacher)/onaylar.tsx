import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { COUNTER_LABEL } from '@iz/shared/homework-status'
import { GroupCard } from '@/teacher/approval-card'
import { useApprovals, usePendingCheckIns } from '@/teacher/approval-queries'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Chips } from '@/ui/chips'
import { EmptyState } from '@/ui/empty-state'
import { Text } from '@/ui/text'

// ONAYLAR — web /teacher/tasks ile aynı kuyruk ve gruplama
// BİLEREK ScrollView (sanal liste DEĞİL, P10c): GroupCard yerel durum taşır
// (açık/kapalı, geri gönderme notu). FlashList satırı geri dönüştürür; bir
// kartta yazılan not başka öğrencinin kartında görünebilirdi. Liste zaten
// öğrenci sayısıyla sınırlı.
// (@iz/shared/loaders/teacher-approvals). İade öğrenciye "Tekrar bak" olarak
// görünür; not isteğe bağlı.
type Tab = 'approval' | 'overdue' | 'checkin'

export default function Approvals() {
  const { c } = useTheme()
  const [tab, setTab] = useState<Tab>('approval')
  const list = useApprovals(tab === 'overdue' ? 'overdue' : 'approval')
  const checkins = usePendingCheckIns()
  const q = tab === 'checkin' ? checkins : list
  const [now] = useState(() => Date.now())
  const daysAgo = (iso: string) => Math.max(0, Math.floor((now - new Date(iso).getTime()) / 86_400_000))

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.background }]} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={q.isRefetching} tintColor={c.primary} onRefresh={() => void q.refetch()} />}
      >
        <Text variant="heading" accessibilityRole="header">
          Onaylar
        </Text>
        <Chips
          label="Liste"
          options={[
            { value: 'approval', label: COUNTER_LABEL.pendingApproval },
            { value: 'overdue', label: COUNTER_LABEL.overdue },
            { value: 'checkin', label: 'Durum bildirimi bekleyen' },
          ]}
          value={tab}
          onChange={v => v && setTab(v)}
        />
        {q.isError ? (
          <View style={styles.block}>
            <EmptyState icon={{ ios: 'wifi.exclamationmark', android: 'wifi_off' }} title="Liste yüklenemedi" description="İnternet bağlantınızı kontrol edip tekrar deneyin." />
            <Button label="Tekrar dene" onPress={() => void q.refetch()} />
          </View>
        ) : q.isPending ? (
          <Text tone="muted">Yükleniyor…</Text>
        ) : tab === 'checkin' ? (
          (checkins.data ?? []).length === 0 ? (
            <EmptyState icon={{ ios: 'checkmark.seal', android: 'verified' }} title="Bekleyen durum bildirimi yok" description="Öğrencilerin durum bildirimlerini zamanında gönderiyor." />
          ) : (
            checkins.data!.map(r => (
              <View key={r.student_id} style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
                <Text style={{ fontWeight: '600' }}>{r.student_full_name ?? '—'}</Text>
                <Text variant="small" tone="muted">
                  {r.pending_check_in_since ? `${daysAgo(r.pending_check_in_since)} gündür bekleniyor` : ''}
                </Text>
              </View>
            ))
          )
        ) : (list.data ?? []).length === 0 ? (
          <EmptyState
            icon={{ ios: 'checkmark.seal', android: 'verified' }}
            title={tab === 'approval' ? 'Onay bekleyen çalışma yok' : 'Geciken çalışma yok'}
            description={tab === 'approval' ? 'Öğrenciler teslim ettiğinde burada görünecek.' : 'Teslim tarihi geçmiş açık çalışma görünmüyor.'}
          />
        ) : (
          list.data!.map(g => <GroupCard key={g.key} group={g} mode={tab === 'overdue' ? 'overdue' : 'approval'} />)
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space[5], gap: space[4], flexGrow: 1 },
  block: { gap: space[2] },
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[2] },
  head: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  item: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space[2], gap: space[2] },
  row: { flexDirection: 'row', gap: space[2] },
  flex: { flex: 1 },
})
