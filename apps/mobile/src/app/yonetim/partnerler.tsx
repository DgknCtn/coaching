import { formatKurusShort } from '@iz/shared/format'
import { useAdminPartners } from '@/admin/queries'
import { AdminCard, AdminScreen } from '@/admin/section'
import { StatCard, StatRow } from '@/ui/stat-card'
import { Text } from '@/ui/text'
import { queryFallback } from '@/ui/query-fallback'

// PARTNERLER (P8d) — salt okunur: partner, kod, getirdiği müşteri ve
// hakediş. Oran değiştirme ve ödeme işaretleme web'de.
const pct = (r: number) => `%${(Math.round(Number(r) * 1000) / 10).toLocaleString('tr-TR')}`

export default function AdminPartners() {
  const q = useAdminPartners()
  const fb = queryFallback(q, { what: 'Partnerler' })
  const rows = q.data ?? []
  const unpaid = rows.reduce((s, r) => s + Number(r.unpaid_kurus ?? 0), 0)
  const payable = rows.reduce((s, r) => s + Number(r.payable_kurus ?? 0), 0)
  return (
    <AdminScreen title="Partnerler" refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      {fb ?? (
        <>
          <StatRow>
            <StatCard label="Partner" value={String(rows.length)} />
            <StatCard label="Ödenmemiş" value={formatKurusShort(unpaid)} />
            <StatCard label="Ödenebilir" value={formatKurusShort(payable)} hint="iade süresi dolan" />
          </StatRow>
          {rows.map(p => (
            <AdminCard key={p.partner_id}>
              <Text style={{ fontWeight: '600' }}>
                {p.name} · {p.code}
              </Text>
              <Text variant="small" tone="muted">
                {p.status === 'active' ? 'Aktif' : 'Pasif'} · komisyon {pct(p.commission_rate)} · müşteri indirimi {pct(p.customer_discount_rate)}
              </Text>
              <Text variant="small" tone="muted">
                {p.referral_count} yönlendirme · {p.paying_count} ödeyen · toplam {formatKurusShort(p.total_kurus)} · ödenmemiş {formatKurusShort(p.unpaid_kurus)}
              </Text>
            </AdminCard>
          ))}
          {!rows.length ? <Text tone="muted">Partner yok.</Text> : null}
        </>
      )}
    </AdminScreen>
  )
}
