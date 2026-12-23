import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { FlashList } from '@shopify/flash-list'
import { router } from 'expo-router'

import { monthLabel, PERIOD_STATE_LABEL, shiftMonth } from '@iz/shared/finance-ledger'
import { formatMoney } from '@iz/shared/format'
import { todayDateString } from '@iz/shared/homework-status'
import { useFinanceOverview } from '@/teacher/finance-queries'
import { useTeacher } from '@/teacher/use-teacher'
import { MIN_TOUCH, space, useTheme } from '@/theme/tokens'
import { Card } from '@/ui/card'
import { EmptyState } from '@/ui/empty-state'
import { PeriodNav } from '@/ui/period-nav'
import { PullToRefresh } from '@/ui/pull-to-refresh'
import { Screen, ScreenRoot } from '@/ui/screen'
import { Text } from '@/ui/text'
import { queryFallback } from '@/ui/query-fallback'

// FİNANS — öğrencilerden alınan ders ücretlerinin takibi (gerçek dünya
// hizmeti; uygulama içi satış değil). Yalnız çalışma alanı sahibi (066).
// Model, fiyat sürümü ve gider düzenleme web'de.
export default function Finance() {
  const { c } = useTheme()
  const t = useTeacher()
  const [month, setMonth] = useState(todayDateString().slice(0, 7))
  const q = useFinanceOverview(month)

  if (t && t.role !== 'owner') {
    return (
      <Screen>
        <EmptyState icon={{ ios: 'lock', android: 'lock' }} title="Bu ekran çalışma alanı sahibine özel" description="Öğrenci ücretleri ve ödeme kayıtları yalnız çalışma alanının sahibi tarafından görülebilir." />
      </Screen>
    )
  }

  const rows = q.data ?? []
  const debt = rows.reduce((s, r) => s + Math.max(0, r.summary.currentBalanceKurus), 0)

  // FlashList (P10c): öğrenci başı satır, durumsuz (geri dönüşüm güvenli).
  const fb = queryFallback(q, { what: 'Finans kayıtları' })
  const header = (
    <View style={styles.header}>
      <PeriodNav unit="ay" label={monthLabel(month)} onShift={by => setMonth(m => shiftMonth(m, by))} />
      {!fb && rows.length > 0 ? (
        <Card style={styles.card}>
          <Text variant="caption" tone="muted">Bugünkü toplam açık</Text>
          <Text variant="title" style={{ fontVariant: ['tabular-nums'] }}>{formatMoney(debt)}</Text>
        </Card>
      ) : null}
    </View>
  )

  return (
    <ScreenRoot>
      <FlashList
        contentInsetAdjustmentBehavior="automatic"
        data={fb ? [] : rows}
        keyExtractor={r => r.id}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <Card>
            {fb ?? (
              <EmptyState icon={{ ios: 'banknote', android: 'payments' }} title="Henüz finans kaydı yok" description="Öğrenci ücretlerini web'deki Finans ekranından tanımlayın; tahsilatları buradan da girebilirsiniz." />
            )}
          </Card>
        }
        ItemSeparatorComponent={Gap}
        contentContainerStyle={styles.content}
        refreshControl={<PullToRefresh onRefresh={() => q.refetch()} />}
        renderItem={({ item: r }) => (
          <Card
            accessibilityRole="link"
            onPress={() => router.push({ pathname: '/finans-ogrenci', params: { id: r.id, ay: month } })}
            style={[styles.card, styles.item]}
          >
            <View style={styles.flex}>
              <Text style={{ fontWeight: '600' }}>{r.fullName}</Text>
              <Text variant="caption" tone="muted">
                {monthLabel(month)}: {PERIOD_STATE_LABEL[r.summary.state]}
              </Text>
            </View>
            <Text style={{ fontVariant: ['tabular-nums'], fontWeight: '600', color: r.summary.currentBalanceKurus > 0 ? c.destructive : c.success }}>
              {r.summary.currentBalanceKurus < 0 ? `+${formatMoney(-r.summary.currentBalanceKurus)}` : formatMoney(r.summary.currentBalanceKurus)}
            </Text>
          </Card>
        )}
      />
    </ScreenRoot>
  )
}

const Gap = () => <View style={{ height: space[3] }} />

const styles = StyleSheet.create({
  content: { padding: space[5] },
  header: { gap: space[3], paddingBottom: space[3] },
  card: { padding: space[3], gap: space[1] },
  item: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: MIN_TOUCH },
  flex: { flex: 1 },
})
