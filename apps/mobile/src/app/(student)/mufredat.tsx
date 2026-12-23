import { useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { FLOW_STATUS_LABEL, durationWeeks, flowItemKey, type FlowStatus } from '@iz/shared/curriculum-flow'
import { useCurriculum } from '@/student/plan-queries'
import { space, useTheme, type Palette } from '@/theme/tokens'
import { Chips } from '@/ui/chips'
import { EmptyState } from '@/ui/empty-state'
import { ListGroup } from '@/ui/list-group'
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
          <ListGroup>
            {d.items.map((item, i) => {
              const status = d.statuses.get(flowItemKey(item, i)) ?? 'later'
              return (
                <View key={item.id ?? i} style={styles.row}>
                  <View style={[styles.dot, { backgroundColor: c[TONE[status]] }]} />
                  <View style={styles.flex}>
                    <Text>{item.name}</Text>
                    <Text variant="caption" tone="muted">
                      <Text variant="caption" style={{ color: c[TONE[status]], fontWeight: '600' }}>
                        {FLOW_STATUS_LABEL[status]}
                      </Text>
                      {` · ${fmt(item.startDate)}–${fmt(item.endDate)} · ${durationWeeks(item)} hafta`}
                    </Text>
                  </View>
                </View>
              )
            })}
          </ListGroup>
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
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3], paddingHorizontal: space[4] },
  dot: { width: 10, height: 10, borderRadius: 5 },
  flex: { flex: 1, gap: 2 },
})
