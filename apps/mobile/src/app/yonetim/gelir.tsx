import { useState } from 'react'
import { View, StyleSheet } from 'react-native'

import { formatDateTr, formatKurusShort } from '@iz/shared/format'
import { monthLabel } from '@iz/shared/admin/types'
import { useAdminRevenue, useResolveOrder } from '@/admin/queries'
import { AdminCard, AdminScreen, SectionTitle } from '@/admin/section'
import { space } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { StatCard, StatRow } from '@/ui/stat-card'
import { Text } from '@/ui/text'
import { TextField } from '@/ui/text-field'
import { queryFallback } from '@/ui/query-fallback'

// GELİR (P8d) — web /admin/gelir'in cep özeti. Bekleyen sipariş elle
// sonuçlandırılabilir: gerekçe + biyometrik onay, yönetim kaydı RPC'de.
export default function AdminRevenue() {
  const q = useAdminRevenue()
  const resolve = useResolveOrder()
  const [openId, setOpenId] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const fb = queryFallback(q, { what: 'Gelir' })
  const r = q.data
  const months = (r?.monthly ?? []).slice(-6).reverse()

  return (
    <AdminScreen title="Gelir" refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      {fb ??
        (!r ? null : (
          <>
            <StatRow>
              <StatCard label="Aktif lisans" value={String(r.active_licenses)} />
              <StatCard label="Lisanslı öğrenci" value={String(r.licensed_students)} />
            </StatRow>
            <SectionTitle>Son aylar</SectionTitle>
            {months.length ? (
              months.map(m => (
                <Text key={m.month} variant="small">
                  {monthLabel(m.month)}: {formatKurusShort(m.kurus)} · {m.orders} sipariş
                </Text>
              ))
            ) : (
              <Text tone="muted">Henüz gelir yok.</Text>
            )}

            <SectionTitle>Bekleyen ödemeler ({r.pending.length})</SectionTitle>
            {r.pending.map(p => (
              <AdminCard key={p.order_id} danger={!p.has_token}>
                <Text style={{ fontWeight: '600' }}>{p.workspace_name}</Text>
                <Text variant="small" tone="muted">
                  {formatKurusShort(p.kurus)} · {formatDateTr(p.created_at)}
                  {p.has_token ? '' : ' · ödeme belirteci yok, elle mutabakat gerekiyor'}
                </Text>
                {openId === p.order_id ? (
                  <View style={styles.form}>
                    <TextField label="Gerekçe (yönetim kaydına yazılır)" value={reason} onChangeText={setReason} multiline maxLength={500} placeholder="En az 10 karakter" />
                    <Button label="Ödendi say" loading={resolve.isPending} onPress={() => resolve.mutate({ orderId: p.order_id, outcome: 'paid', reason }, { onSuccess: () => setOpenId(null) })} />
                    <Button label="Başarısız say" variant="destructive" loading={resolve.isPending} onPress={() => resolve.mutate({ orderId: p.order_id, outcome: 'failed', reason }, { onSuccess: () => setOpenId(null) })} />
                    <Button label="Vazgeç" variant="ghost" onPress={() => setOpenId(null)} />
                  </View>
                ) : (
                  <Button
                    label="Sonuçlandır"
                    variant="secondary"
                    onPress={() => {
                      setOpenId(p.order_id)
                      setReason('')
                    }}
                  />
                )}
              </AdminCard>
            ))}

            {r.failed.length ? <SectionTitle>Başarısız tahsilat</SectionTitle> : null}
            {r.failed.slice(0, 10).map(f => (
              <Text key={f.order_id} variant="small">
                {f.workspace_name}: {formatKurusShort(f.kurus)} · {formatDateTr(f.at)}
                {f.reason ? ` · ${f.reason}` : ''}
              </Text>
            ))}

            {r.expiring.length ? <SectionTitle>Süresi yaklaşanlar</SectionTitle> : null}
            {r.expiring.map(e => (
              <Text key={`${e.workspace_id}-${e.kind}`} variant="small">
                {e.workspace_name}: {e.kind === 'trial' ? 'deneme' : 'lisans'} {formatDateTr(e.ends_at)}
                {e.student_count ? ` · ${e.student_count} öğrenci` : ''}
              </Text>
            ))}
          </>
        ))}
    </AdminScreen>
  )
}

const styles = StyleSheet.create({ form: { gap: space[2], marginTop: space[2] } })
