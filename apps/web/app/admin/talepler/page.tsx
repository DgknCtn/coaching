import type { AdminTicketRow as TicketRow, SupportMetrics } from '@iz/shared/admin/types'
import type { Metadata } from 'next'
import { LifeBuoy } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { Section } from '@/components/shared/section'
import { EmptyState } from '@/components/shared/empty-state'
import { createClient } from '@/lib/supabase/server'
import { ticketCategoryLabel, ticketStatusLabel, ticketStatusVariant } from '@/lib/support'
import { formatRelativeTr } from '@/lib/format'
import { AdminTicket } from './admin-ticket'
import { KpiCard } from '@/components/admin/kpi-card'
import { SectionUnavailable } from '@/components/shared/section-unavailable'
import { ticketWait } from '@iz/shared/admin/inbox'

// Yönetim 7/8: destek yükü (admin_support_metrics, 124) — son 90 gün.

/** 0,4 sa → "25 dk"; 30 sa → "1,3 gün" */
function formatReplyTime(hours: number | null): string {
  if (hours === null) return '—'
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} dk`
  if (hours < 24) return `${hours.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} sa`
  return `${(hours / 24).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} gün`
}

export const metadata: Metadata = { title: 'Destek Talepleri' }
export const dynamic = 'force-dynamic'

// DESTEK TALEPLERİ — yönetim görünümü.
//
// Sıralama RPC'de: açık talepler üstte, sonra en son hareket eden.
// Sıralamayı burada yapmak, sayfalama eklendiğinde yanlış sonuç
// üretirdi — ilk 100 kayıt alınıp sonra sıralanmış olurdu.


/**
 * "Kaç gündür bekliyor" — açık taleplerin gerçek önceliği.
 *
 * Liste son hareket zamanına göre sıralı ama ekranda yalnız bir tarih
 * yazıyordu; 3 gündür yanıtsız duran bir talebi 3 saatlik olandan ayırmak
 * için okuyanın kafadan çıkarma yapması gerekiyordu.
 */

export default async function AdminTicketsPage({ searchParams }: { searchParams: Promise<{ talep?: string }> }) {
  const { talep } = await searchParams
  const supabase = await createClient()

  const [ticketsRes, metricsRes] = await Promise.all([
    supabase.rpc('admin_list_tickets', {
      p_status: null,
      p_limit: 200,
    }),
    supabase.rpc('admin_support_metrics', { p_days: 90 }),
  ])
  const metrics = metricsRes.error ? null : (metricsRes.data as unknown as SupportMetrics)
  const categories = Object.entries(metrics?.by_category ?? {}).sort((a, b) => b[1] - a[1])

  const ok = !ticketsRes.error
  const rows = (ticketsRes.data ?? []) as unknown as TicketRow[]
  const now = Date.now()
  // Sıra bizde: en uzun bekleyen üstte. Yanıtlananda sıra müşteridedir.
  const ours = rows.filter((r) => r.status === 'open').sort((a, b) => Date.parse(a.last_message_at) - Date.parse(b.last_message_at))
  const theirs = rows.filter((r) => r.status !== 'open' && r.status !== 'closed')
  const closed = rows.filter((r) => r.status === 'closed')
  const stale = ours.filter((t) => ticketWait(t, now).days >= 2).length

  const ticket = (t: TicketRow) => {
    const wait = ticketWait(t, now)
    return (
      <AdminTicket
        key={t.ticket_id}
        ticketId={t.ticket_id}
        subject={t.subject}
        workspaceName={t.workspace_name}
        openedBy={t.opened_by}
        category={ticketCategoryLabel(t.category)}
        statusLabel={ticketStatusLabel(t.status)}
        statusVariant={ticketStatusVariant(t.status)}
        closed={t.status === 'closed'}
        messageCount={t.message_count}
        lastMessageLabel={formatRelativeTr(t.last_message_at)}
        // Rozet yalnız sıra bizdeyken ve gerçekten gecikince.
        waitingLabel={wait.ours && wait.days >= 2 ? `${wait.days} gündür yanıtsız` : undefined}
        defaultOpen={t.ticket_id === talep}
      />
    )
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Destek Talepleri"
        subtitle={
          !ok ? undefined
          : ours.length === 0 ? 'Yanıt bekleyen talep yok.'
          : `${ours.length} talep yanıt bekliyor${stale > 0 ? ` · ${stale} tanesi 2 günden uzun süredir` : ''}`
        }
        className="mb-8"
      />

      {!ok ? (
        <SectionUnavailable title="Destek talepleri alınamadı" retryHref="/admin/talepler" />
      ) : (
        <>
          <Section title={`Yanıt bekleyen (${ours.length})`} variant="card">
            {ours.length === 0 ? (
              <EmptyState icon={LifeBuoy} title="Yanıt bekleyen talep yok" description="Yeni bir mesaj geldiğinde burada görünür." />
            ) : (
              <div className="divide-y px-4">{ours.map(ticket)}</div>
            )}
          </Section>
          {theirs.length > 0 && (
            <Section title={`Yanıtlanan (${theirs.length})`} description="Son sözü biz söyledik; müşteri yazarsa yukarı taşınır." variant="card">
              <div className="divide-y px-4">{theirs.map(ticket)}</div>
            </Section>
          )}
          {closed.length > 0 && (
            <Section title={`Kapatılanlar (${closed.length})`} variant="card">
              <div className="divide-y px-4">{closed.map(ticket)}</div>
            </Section>
          )}
        </>
      )}

      {metrics && metrics.tickets > 0 && (
        <Section title="Son 90 gün" description="İlk yanıt: talebin açılmasından ilk ekip yanıtına kadar geçen süre">
          <div className="grid gap-3 sm:grid-cols-3">
            <KpiCard
              label="İlk yanıt (ortanca)"
              value={formatReplyTime(metrics.median_first_reply_hours)}
              hint={`${metrics.answered} / ${metrics.tickets} talep yanıtlandı`}
            />
            <KpiCard label="Talep" value={metrics.tickets} />
            <KpiCard
              label="En sık kategori"
              value={categories[0] ? ticketCategoryLabel(categories[0][0]) : '—'}
              hint={categories
                .slice(0, 4)
                .map(([c, n]) => `${ticketCategoryLabel(c)} ${n}`)
                .join(' · ')}
            />
          </div>
        </Section>
      )}
    </div>
  )
}
