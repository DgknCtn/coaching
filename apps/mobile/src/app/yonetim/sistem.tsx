import { formatBytes } from '@iz/shared/admin/types'
import { formatDateTimeTr, formatDateTr } from '@iz/shared/format'
import { useAdminSystem } from '@/admin/queries'
import { AdminCard, AdminScreen, SectionTitle } from '@/admin/section'
import { StatCard, StatRow } from '@/ui/stat-card'
import { Text } from '@/ui/text'
import { queryFallback } from '@/ui/query-fallback'

// SİSTEM (P8d) — salt okunur: zamanlanmış işler, veritabanı boyutu,
// saklama ve silme kuyruğu (KVKK, Apple 5.1.1(v)), PIN kilitleri.
const SCOPE: Record<string, string> = { workspace: 'Çalışma alanı', student: 'Öğrenci', member: 'Üye' }

export default function AdminSystem() {
  const q = useAdminSystem()
  const fb = queryFallback(q, { what: 'Sistem' })
  const s = q.data?.system
  const pending = (q.data?.deletions ?? []).filter(d => d.status === 'pending')
  return (
    <AdminScreen title="Sistem" refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      {fb ??
        (!s ? null : (
          <>
            <StatRow>
              <StatCard label="Veritabanı" value={formatBytes(s.db_bytes)} />
              <StatCard label="PIN kilitli" value={String(s.pin_locked)} />
              <StatCard label="Temizlenmemiş" value={String(s.purge_overdue)} tone={s.purge_overdue ? 'destructive' : undefined} hint="90 günü geçen kayıt" />
            </StatRow>
            <SectionTitle>Zamanlanmış işler</SectionTitle>
            {s.cron.map(j => (
              <AdminCard key={`${j.job}-${j.started_at}`} danger={j.ok === false}>
                <Text style={{ fontWeight: '600' }}>{j.job}</Text>
                <Text variant="small" tone={j.ok === false ? 'destructive' : 'muted'}>
                  {formatDateTimeTr(j.started_at)} · {j.ok === false ? 'başarısız' : j.ok ? 'başarılı' : 'sürüyor'}
                  {j.affected !== null ? ` · ${j.affected} kayıt` : ''}
                </Text>
                {j.error ? <Text variant="small" tone="destructive">{j.error}</Text> : null}
              </AdminCard>
            ))}
            <SectionTitle>Silme talepleri ({pending.length} bekleyen)</SectionTitle>
            {pending.length ? (
              pending.map(d => (
                <Text key={d.request_id} variant="small">
                  {SCOPE[d.scope] ?? d.scope} · {d.workspace_name} · {d.requested_by_name ?? '—'} · yürütme {formatDateTr(d.execute_after)}
                </Text>
              ))
            ) : (
              <Text tone="muted">Bekleyen silme talebi yok.</Text>
            )}
            <SectionTitle>En büyük tablolar</SectionTitle>
            {s.tables.slice(0, 8).map(t => (
              <Text key={t.name} variant="small">
                {t.name}: {formatBytes(t.bytes)} · {t.rows.toLocaleString('tr-TR')} satır
              </Text>
            ))}
          </>
        ))}
    </AdminScreen>
  )
}
