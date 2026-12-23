import { useState } from 'react'
import { StyleSheet } from 'react-native'

import { formatDateTr } from '@iz/shared/format'
import { svc, supabase, useSettingsOp, useTerms } from '@/teacher/settings-queries'
import { space } from '@/theme/tokens'
import { ActionItem, ActionRow } from '@/ui/action-row'
import { Button } from '@/ui/button'
import { Card } from '@/ui/card'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// DÖNEMLER — web /teacher/terms ile aynı servis. Tek aktif dönem; ödevler
// aktif döneme yazılır.
const STATUS: Record<string, string> = { active: 'Aktif', draft: 'Taslak', completed: 'Tamamlandı' }

export default function Terms() {
  const q = useTerms()
  const [name, setName] = useState('')
  const create = useSettingsOp((ctx, n: string) => svc.createTerm(supabase, ctx, n), 'Dönem oluşturuldu.')
  const activate = useSettingsOp((ctx, id: string) => svc.setTermActive(supabase, ctx, id), 'Aktif dönem değişti.')
  const archive = useSettingsOp((ctx, id: string) => svc.archiveTerm(supabase, ctx, id), 'Dönem arşivlendi.')

  return (
    <Screen>
      {queryFallback(q, { what: 'Dönemler' })}
      {(q.data ?? []).map(t => (
        <Card key={t.id} outline={t.status === 'active' ? 'primary' : undefined} style={styles.card}>
          <Text style={{ fontWeight: '600' }}>{t.name}</Text>
          <Text variant="small" tone="muted">
            {STATUS[t.status] ?? t.status}
            {t.start_date ? ` · ${formatDateTr(t.start_date)}` : ''}
            {t.end_date ? ` – ${formatDateTr(t.end_date)}` : ''}
          </Text>
          {t.status !== 'active' ? (
            <ActionRow>
              <ActionItem>
                <Button label="Aktif yap" variant="secondary" loading={activate.isPending} onPress={() => activate.mutate(t.id)} />
              </ActionItem>
              <ActionItem>
                <Button label="Arşivle" variant="ghost" onPress={() => archive.mutate(t.id)} />
              </ActionItem>
            </ActionRow>
          ) : null}
        </Card>
      ))}
      <TextField label="Yeni dönem adı" value={name} onChangeText={setName} maxLength={120} placeholder="ör. 2026-2027 Güz" />
      {name.trim() ? <Button label="Dönem oluştur" loading={create.isPending} onPress={() => create.mutate(name, { onSuccess: () => setName('') })} /> : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  card: { padding: space[3], gap: space[2] },
  row: { flexDirection: 'row', gap: space[2] },
  flex: { flex: 1 },
})
