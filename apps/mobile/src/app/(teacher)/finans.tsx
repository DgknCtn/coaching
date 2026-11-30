import { useState } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'

import { monthLabel, PERIOD_STATE_LABEL, shiftMonth } from '@iz/shared/finance-ledger'
import { todayDateString } from '@iz/shared/homework-status'
import { formatTl, useFinanceOverview } from '@/teacher/finance-queries'
import { useTeacher } from '@/teacher/use-teacher'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { BackLink } from '@/ui/back-link'
import { Button } from '@/ui/button'
import { EmptyState } from '@/ui/empty-state'
import { Text } from '@/ui/text'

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
      <SafeAreaView style={[styles.root, { backgroundColor: c.background }]}>
        <View style={styles.content}>
          <BackLink label="Daha" />
          <EmptyState icon={{ ios: 'lock', android: 'lock' }} title="Bu ekran çalışma alanı sahibine özel" description="Öğrenci ücretleri ve ödeme kayıtları yalnız çalışma alanının sahibi tarafından görülebilir." />
        </View>
      </SafeAreaView>
    )
  }

  const rows = q.data ?? []
  const debt = rows.reduce((s, r) => s + Math.max(0, r.summary.currentBalanceKurus), 0)

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: c.background }]} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={q.isRefetching} tintColor={c.primary} onRefresh={() => void q.refetch()} />}
      >
        <BackLink label="Daha" />
        <Text variant="heading" accessibilityRole="header">
          Finans
        </Text>
        <View style={styles.row}>
          <Pressable accessibilityRole="button" accessibilityLabel="Önceki ay" onPress={() => setMonth(m => shiftMonth(m, -1))} style={styles.nav} hitSlop={8}>
            <Text tone="primary" variant="lead">‹</Text>
          </Pressable>
          <Text style={[styles.flex, { textAlign: 'center', fontWeight: '600' }]}>{monthLabel(month)}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Sonraki ay" onPress={() => setMonth(m => shiftMonth(m, 1))} style={styles.nav} hitSlop={8}>
            <Text tone="primary" variant="lead">›</Text>
          </Pressable>
        </View>
        {q.isError ? (
          <View style={styles.block}>
            <EmptyState icon={{ ios: 'wifi.exclamationmark', android: 'wifi_off' }} title="Finans kayıtları yüklenemedi" description="İnternet bağlantınızı kontrol edip tekrar deneyin." />
            <Button label="Tekrar dene" onPress={() => void q.refetch()} />
          </View>
        ) : q.isPending ? (
          <Text tone="muted">Yükleniyor…</Text>
        ) : rows.length === 0 ? (
          <EmptyState icon={{ ios: 'banknote', android: 'payments' }} title="Henüz finans kaydı yok" description="Öğrenci ücretlerini web'deki Finans ekranından tanımlayın; tahsilatları buradan da girebilirsiniz." />
        ) : (
          <>
            <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text variant="caption" tone="muted">Bugünkü toplam açık</Text>
              <Text variant="title" style={{ fontVariant: ['tabular-nums'] }}>{formatTl(debt)}</Text>
            </View>
            {rows.map(r => (
              <Pressable
                key={r.id}
                accessibilityRole="link"
                onPress={() => router.push({ pathname: '/finans-ogrenci', params: { id: r.id, ay: month } })}
                style={[styles.card, styles.item, { backgroundColor: c.card, borderColor: c.border }]}
              >
                <View style={styles.flex}>
                  <Text style={{ fontWeight: '600' }}>{r.fullName}</Text>
                  <Text variant="caption" tone="muted">
                    {monthLabel(month)}: {PERIOD_STATE_LABEL[r.summary.state]}
                  </Text>
                </View>
                <Text style={{ fontVariant: ['tabular-nums'], fontWeight: '600', color: r.summary.currentBalanceKurus > 0 ? c.destructive : c.success }}>
                  {r.summary.currentBalanceKurus < 0 ? `+${formatTl(-r.summary.currentBalanceKurus)}` : formatTl(r.summary.currentBalanceKurus)}
                </Text>
              </Pressable>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space[5], gap: space[3], flexGrow: 1 },
  block: { gap: space[2] },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space[3], gap: space[1] },
  item: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: MIN_TOUCH },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  flex: { flex: 1 },
  nav: { minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
})
