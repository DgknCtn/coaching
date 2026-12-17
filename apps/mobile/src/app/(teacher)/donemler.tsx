import { useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { formatDateTr } from '@iz/shared/format'
import { svc, supabase, useSettingsOp, useTerms } from '@/teacher/settings-queries'
import { radius, space, useTheme } from '@/theme/tokens'
import { BackLink } from '@/ui/back-link'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// DÖNEMLER — web /teacher/terms ile aynı servis. Tek aktif dönem; ödevler
// aktif döneme yazılır.
const STATUS: Record<string, string> = { active: 'Aktif', draft: 'Taslak', completed: 'Tamamlandı' }

export default function Terms() {
  const { c } = useTheme()
  const q = useTerms()
  const [name, setName] = useState('')
  const create = useSettingsOp((ctx, n: string) => svc.createTerm(supabase, ctx, n), 'Dönem oluşturuldu.')
  const activate = useSettingsOp((ctx, id: string) => svc.setTermActive(supabase, ctx, id), 'Aktif dönem değişti.')
  const archive = useSettingsOp((ctx, id: string) => svc.archiveTerm(supabase, ctx, id), 'Dönem arşivlendi.')

  return (
    <Screen>
      <BackLink label="Daha" />
      <Text variant="heading" accessibilityRole="header">
        Dönemler
      </Text>
      {queryFallback(q, { what: 'Dönemler' })}
      {(q.data ?? []).map(t => (
        <View key={t.id} style={[styles.card, { backgroundColor: c.card, borderColor: t.status === 'active' ? c.primary : c.border }]}>
          <Text style={{ fontWeight: '600' }}>{t.name}</Text>
          <Text variant="small" tone="muted">
            {STATUS[t.status] ?? t.status}
            {t.start_date ? ` · ${formatDateTr(t.start_date)}` : ''}
            {t.end_date ? ` – ${formatDateTr(t.end_date)}` : ''}
          </Text>
          {t.status !== 'active' ? (
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button label="Aktif yap" variant="secondary" loading={activate.isPending} onPress={() => activate.mutate(t.id)} />
              </View>
              <View style={styles.flex}>
                <Button label="Arşivle" variant="ghost" onPress={() => archive.mutate(t.id)} />
              </View>
            </View>
          ) : null}
        </View>
      ))}
      <TextField label="Yeni dönem adı" value={name} onChangeText={setName} maxLength={120} placeholder="ör. 2026-2027 Güz" />
      {name.trim() ? <Button label="Dönem oluştur" loading={create.isPending} onPress={() => create.mutate(name, { onSuccess: () => setName('') })} /> : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space[3], gap: space[2] },
  row: { flexDirection: 'row', gap: space[2] },
  flex: { flex: 1 },
})
