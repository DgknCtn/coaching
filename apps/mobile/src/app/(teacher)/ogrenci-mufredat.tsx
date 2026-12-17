import { useState } from 'react'
import { StyleSheet, Switch, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'

import { FLOW_STATUS_LABEL, flowItemKey, type FlowStatus } from '@iz/shared/curriculum-flow'
import { useAssignTemplate, useCurriculumTemplates, useSetPassed, useTeacherCurriculum } from '@/teacher/plan-queries'
import { radius, space, useTheme, type Palette } from '@/theme/tokens'
import { BackLink } from '@/ui/back-link'
import { Button } from '@/ui/button'
import { Chips } from '@/ui/chips'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { queryFallback } from '@/ui/query-fallback'

// ÖĞRENCİNİN AKADEMİK AKIŞI (öğretmen) — "Geçildi" işareti ve şablondan
// akış kurma. Planlanan bitişin geçmesi konuyu ASLA geçildi yapmaz (MA-08);
// yalnız öğretmen işaretler. Şablon düzenleme web'de.
const TONE: Record<FlowStatus, keyof Palette> = {
  passed: 'success',
  in_progress: 'primary',
  current: 'primary',
  soon: 'warning',
  later: 'mutedForeground',
}
const fmt = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`

export default function StudentCurriculum() {
  const { c } = useTheme()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [scope, setScope] = useState<string | null>(null)
  const [template, setTemplate] = useState<string | null>(null)
  const q = useTeacherCurriculum(id, scope)
  const templates = useCurriculumTemplates()
  const passed = useSetPassed()
  const assign = useAssignTemplate()
  const d = q.data

  return (
    <Screen>
      <BackLink label="Öğrenci" />
      <Text variant="heading" accessibilityRole="header">
        Akademik akış
      </Text>
      {queryFallback(q, { what: 'Akademik akış' }) ?? (d && d.items.length > 0 ? (
        <View style={styles.block}>
          {d.scopes.length > 1 ? <Chips label="Ders" options={d.scopes.map(s => ({ value: s.id, label: s.name }))} value={d.activeScopeId} onChange={setScope} /> : null}
          <Text variant="small" tone="muted">
            {d.items.filter(i => i.passed).length} / {d.items.length} konu geçildi
          </Text>
          <View style={[styles.list, { borderColor: c.border, backgroundColor: c.card }]}>
            {d.items.map((item, i) => {
              const status = d.statuses.get(flowItemKey(item, i)) ?? 'later'
              return (
                <View key={item.id ?? i} style={[styles.row, { borderColor: c.border }]}>
                  <View style={styles.flex}>
                    <Text>{item.name}</Text>
                    <Text variant="caption" style={{ color: c[TONE[status]], fontWeight: '600' }}>
                      {FLOW_STATUS_LABEL[status]} · {fmt(item.startDate)} – {fmt(item.endDate)}
                    </Text>
                  </View>
                  <Switch
                    accessibilityLabel={`${item.name} geçildi`}
                    value={item.passed}
                    disabled={!item.id || passed.isPending}
                    onValueChange={v => {
                      if (item.id) passed.mutate({ itemId: item.id, passed: v })
                    }}
                    trackColor={{ true: c.success }}
                  />
                </View>
              )
            })}
          </View>
        </View>
      ) : (
        <Text tone="muted">Bu öğrenci için henüz bir akış yok.</Text>
      ))}

      <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
        <Text style={{ fontWeight: '600' }} accessibilityRole="header">
          Şablondan akış kur
        </Text>
        {(templates.data ?? []).length === 0 ? (
          <Text variant="small" tone="muted">
            Henüz müfredat şablonunuz yok. Şablonları web&apos;deki Müfredat ekranından oluşturabilirsiniz.
          </Text>
        ) : (
          <>
            <Chips
              label="Şablon"
              options={(templates.data ?? []).map(t => ({ value: t.id, label: t.scope ? `${t.name} · ${t.scope}` : t.name }))}
              value={template}
              onChange={setTemplate}
            />
            <Text variant="caption" tone="muted">
              Akış bugünden başlar. Aynı dersin geçilmiş konuları korunur.
            </Text>
            <Button label="Akışı kur" disabled={!template} loading={assign.isPending} onPress={() => template && assign.mutate({ studentId: id!, templateId: template })} />
          </>
        )}
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  block: { gap: space[2] },
  list: { borderWidth: 1, borderRadius: radius.lg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], padding: space[3], borderBottomWidth: StyleSheet.hairlineWidth },
  card: { borderWidth: 1, borderRadius: radius.xl, padding: space[4], gap: space[3] },
  flex: { flex: 1, gap: 2 },
})
