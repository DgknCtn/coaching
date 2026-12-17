import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'

import { FLOW_STATUS_LABEL, durationWeeks, flowItemKey, type FlowStatus } from '@iz/shared/curriculum-flow'
import { useCurriculum } from '@/student/plan-queries'
import { radius, space, useTheme, type Palette } from '@/theme/tokens'
import { Chips } from '@/ui/chips'
import { EmptyState } from '@/ui/empty-state'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { queryFallback } from '@/ui/query-fallback'

// AKADEMİK AKIŞIM — salt okunur (web /student/curriculum). Renk tek başına
// anlam taşımaz; her satırda durumun adı da yazar.
const TONE: Record<FlowStatus, keyof Palette> = {
  passed: 'success',
  in_progress: 'primary',
  current: 'primary',
  soon: 'warning',
  later: 'mutedForeground',
}
const fmt = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`

export default function Curriculum() {
  const { c } = useTheme()
  const [scope, setScope] = useState<string | null>(null)
  const q = useCurriculum(scope)
  const fb = queryFallback(q, { what: 'Akademik akışın', sen: true })
  const d = q.data

  return (
    <Screen>
      <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12}>
        <Text tone="primary">‹ Kitaplarım</Text>
      </Pressable>
      <Text variant="heading" accessibilityRole="header">
        Akademik Akışım
      </Text>
      <Text tone="muted">Öğretmeninin senin için kurduğu konu planı. Şu an neredesin, sırada ne var?</Text>
      {fb ? (
        fb
      ) : !d || d.items.length === 0 ? (
        <EmptyState icon={{ ios: 'calendar', android: 'date_range' }} title="Henüz bir akış yok" description="Öğretmenin senin için bir konu planı kurduğunda burada görünecek." />
      ) : (
        <View style={styles.block}>
          {d.scopes.length > 1 ? (
            <Chips label="Ders" options={d.scopes.map(s => ({ value: s.id, label: s.name }))} value={d.activeScopeId} onChange={setScope} />
          ) : null}
          <Text variant="small" tone="muted">
            Toplam {d.summary.totalWeeks} hafta
            {d.summary.firstStart && d.summary.lastEnd ? ` · ${fmt(d.summary.firstStart)} – ${fmt(d.summary.lastEnd)}` : ''}
          </Text>
          <View style={[styles.list, { borderColor: c.border, backgroundColor: c.card }]}>
            {d.items.map((item, i) => {
              const status = d.statuses.get(flowItemKey(item, i)) ?? 'later'
              return (
                <View key={item.id ?? i} style={[styles.row, { borderColor: c.border }]}>
                  <View style={[styles.dot, { backgroundColor: c[TONE[status]] }]} />
                  <View style={styles.flex}>
                    <Text>{item.name}</Text>
                    <Text variant="caption" style={{ color: c[TONE[status]], fontWeight: '600' }}>
                      {FLOW_STATUS_LABEL[status]}
                    </Text>
                  </View>
                  <Text variant="caption" tone="muted" style={{ fontVariant: ['tabular-nums'] }}>
                    {fmt(item.startDate)} – {fmt(item.endDate)} · {durationWeeks(item)} hf
                  </Text>
                </View>
              )
            })}
          </View>
          <Text variant="small" tone="muted">
            Tarihler plandır, söz değildir; öğretmenin gerektiğinde kaydırır. Zamanı gelmemiş bir konuya da çalışabilirsin.
          </Text>
        </View>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  block: { gap: space[3] },
  list: { borderWidth: 1, borderRadius: radius.lg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], padding: space[3], borderTopWidth: StyleSheet.hairlineWidth },
  dot: { width: 10, height: 10, borderRadius: 5 },
  flex: { flex: 1 },
})
