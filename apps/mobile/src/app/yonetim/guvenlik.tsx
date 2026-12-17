import { AUTH_EVENT_LABEL } from '@iz/shared/auth-events'
import { locationLabel } from '@iz/shared/auth-event-display'
import { formatDateTimeTr } from '@iz/shared/format'
import { useAdminSecurity } from '@/admin/queries'
import { AdminCard, AdminScreen, SectionTitle } from '@/admin/section'
import { StatCard, StatRow } from '@/ui/stat-card'
import { Text } from '@/ui/text'
import { queryFallback } from '@/ui/query-fallback'

// GÜVENLİK (P8d) — salt okunur: son 24 saatin giriş özeti, çok hesap
// deneyen kaynaklar (7 gün), son olaylar. Ayrıntılı süzgeç web'de.
export default function AdminSecurity() {
  const q = useAdminSecurity()
  const fb = queryFallback(q, { what: 'Güvenlik' })
  const d = q.data
  const s = d?.summary
  return (
    <AdminScreen title="Güvenlik" refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      {fb ??
        (!d ? null : (
          <>
            <Text variant="small" tone="muted">Son 24 saat</Text>
            <StatRow>
              <StatCard label="Başarılı" value={String(s?.basarili ?? 0)} />
              <StatCard label="Başarısız" value={String(s?.basarisiz ?? 0)} tone={s?.basarisiz ? 'destructive' : undefined} />
              <StatCard label="Engellenen" value={String(s?.engellenen ?? 0)} tone={s?.engellenen ? 'destructive' : undefined} />
            </StatRow>
            <SectionTitle>Şüpheli kaynaklar (7 gün)</SectionTitle>
            {d.suspicious.length ? (
              d.suspicious.map(r => (
                <AdminCard key={r.ip_hash} danger={r.basarili > 0}>
                  <Text style={{ fontWeight: '600' }}>{r.ornek_ip ?? 'Gizli kaynak'}</Text>
                  <Text variant="small" tone="muted">
                    {r.hesap_sayisi} hesap · {r.basarisiz} başarısız · {r.engellenen} engellenen · {r.basarili} başarılı
                    {r.ulkeler ? ` · ${r.ulkeler}` : ''}
                  </Text>
                  <Text variant="small" tone="muted">Son olay {formatDateTimeTr(r.son_olay)}</Text>
                </AdminCard>
              ))
            ) : (
              <Text tone="muted">Şüpheli kaynak yok.</Text>
            )}
            <SectionTitle>Son olaylar</SectionTitle>
            {d.events.map(e => (
              <Text key={e.id} variant="small">
                {formatDateTimeTr(e.created_at)} · {AUTH_EVENT_LABEL[e.event_type] ?? e.event_type} · {e.actor_name ?? '—'}
                {e.workspace_name ? ` (${e.workspace_name})` : ''} · {locationLabel(e)}
              </Text>
            ))}
          </>
        ))}
    </AdminScreen>
  )
}
