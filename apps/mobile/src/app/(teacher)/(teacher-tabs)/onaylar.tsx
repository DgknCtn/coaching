import { useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { COUNTER_LABEL } from '@iz/shared/homework-status'
import { GroupCard } from '@/teacher/approval-card'
import { ApprovalDeck } from '@/teacher/approval-deck'
import { useApprovals, usePendingCheckIns } from '@/teacher/approval-queries'
import { space } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { EmptyState } from '@/ui/empty-state'
import { FilterRow } from '@/ui/filter-row'
import { IconButton } from '@/ui/icon-button'
import { PullToRefresh } from '@/ui/pull-to-refresh'
import { ScreenRoot, ScreenScroll } from '@/ui/screen'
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
  const [tab, setTab] = useState<Tab>('approval')
  const [asList, setAsList] = useState(false)
  const list = useApprovals(tab === 'overdue' ? 'overdue' : 'approval')
  const checkins = usePendingCheckIns()
  const q = tab === 'checkin' ? checkins : list
  const [now] = useState(() => Date.now())
  const daysAgo = (iso: string) => Math.max(0, Math.floor((now - new Date(iso).getTime()) / 86_400_000))

  return (
    <ScreenRoot>
      <ScreenScroll
        contentContainerStyle={styles.content}
        refreshControl={<PullToRefresh onRefresh={() => q.refetch()} />}
      >
        <View style={styles.head}>
          <Text variant="heading" accessibilityRole="header" style={styles.flex}>
            Onaylar
          </Text>
          {tab === 'approval' && list.data?.length ? (
            <IconButton
              icon={asList ? { ios: 'rectangle.stack', android: 'style' } : { ios: 'list.bullet', android: 'format_list_bulleted' }}
              label={asList ? 'Tek tek göster' : 'Liste olarak göster'}
              onPress={() => setAsList(!asList)}
            />
          ) : null}
        </View>
        <FilterRow
          label="Liste"
          options={[
            { value: 'approval', label: COUNTER_LABEL.pendingApproval },
            { value: 'overdue', label: COUNTER_LABEL.overdue },
            { value: 'checkin', label: 'Haber alınamayan' },
          ]}
          value={tab}
          onChange={setTab}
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
              <Card key={r.student_id} style={styles.card}>
                <Text style={{ fontWeight: '600' }}>{r.student_full_name ?? '—'}</Text>
                <Text variant="small" tone="muted">
                  {r.pending_check_in_since ? `${daysAgo(r.pending_check_in_since)} gündür bekleniyor` : ''}
                </Text>
              </Card>
            ))
          )
        ) : (list.data ?? []).length === 0 ? (
          <EmptyState
            icon={{ ios: 'checkmark.seal', android: 'verified' }}
            mascot={tab === 'approval' ? 'cheer' : undefined}
            title={tab === 'approval' ? 'Onay bekleyen çalışma yok' : 'Geciken çalışma yok'}
            description={tab === 'approval' ? 'Öğrenciler teslim ettiğinde burada görünecek.' : 'Teslim tarihi geçmiş açık çalışma görünmüyor.'}
          />
        ) : tab === 'approval' && !asList ? (
          <ApprovalDeck groups={list.data!} />
        ) : (
          list.data!.map(g => <GroupCard key={g.key} group={g} mode={tab === 'overdue' ? 'overdue' : 'approval'} />)
        )}
      </ScreenScroll>
    </ScreenRoot>
  )
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  content: { padding: space[5], gap: space[4] },
  block: { gap: space[2] },
  card: { padding: space[4], gap: space[2] },
})
