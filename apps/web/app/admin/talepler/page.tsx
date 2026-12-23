import type { AdminTicketRow as TicketRow, SupportMetrics } from '@iz/shared/admin/types'
import type { Metadata } from 'next'
import { LifeBuoy } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { Section } from '@/components/shared/section'
import { EmptyState } from '@/components/shared/empty-state'
import { createClient } from '@/lib/supabase/server'
import { ticketCategoryLabel, ticketStatusLabel, ticketStatusVariant } from '@/lib/support'
import { formatRelativeTr } from '@/lib/format'
import { TicketThread } from './ticket-thread'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import Link from 'next/link'
import { KpiCard, KpiGroup } from '@/components/admin/kpi-card'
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

  // Geniş ekranda sırası gelen talep kendiliğinden açık; telefonda önce liste.
  const chosen = rows.find((r) => r.ticket_id === talep) ?? null
  const selected = chosen ?? ours[0] ?? rows[0] ?? null

  const item = (t: TicketRow) => {
    const wait = ticketWait(t, now)
    const active = t.ticket_id === selected?.ticket_id
    return (
      <li key={t.ticket_id}>
        <Link
          href={`/admin/talepler?talep=${t.ticket_id}`}
          aria-current={active ? 'true' : undefined}
          className={cn(
            'block border-l-2 px-4 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
            active ? 'border-transparent hover:bg-muted/50 lg:border-primary lg:bg-muted/60' : 'border-transparent hover:bg-muted/50'
          )}
        >
          <span className="flex items-start justify-between gap-3">
            <span className="min-w-0 font-medium break-words">{t.subject}</span>
            <span className="shrink-0 text-xs leading-5 text-muted-foreground">{formatRelativeTr(t.last_message_at)}</span>
          </span>
          <span className="mt-0.5 block text-muted-foreground">
            {t.workspace_name} · {ticketCategoryLabel(t.category)} · {t.message_count} mesaj
          </span>
          {/* Yalnız sıra bizdeyken ve gerçekten gecikince. */}
          {wait.ours && wait.days >= 2 && (
            <Badge variant="warning" className="mt-1.5">
              {wait.days} gündür yanıtsız
            </Badge>
          )}
        </Link>
      </li>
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
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <div className={cn('space-y-6', chosen && 'hidden lg:block')}>
            <Section title={`Yanıt bekleyen (${ours.length})`} variant="card">
              {ours.length === 0 ? (
                <EmptyState compact icon={LifeBuoy} title="Yanıt bekleyen talep yok" description="Yeni mesaj burada görünür." />
              ) : (
                <ul className="divide-y">{ours.map(item)}</ul>
              )}
            </Section>
            {theirs.length > 0 && (
              <Section title={`Yanıtlanan (${theirs.length})`} description="Sıra müşteride." variant="card">
                <ul className="divide-y">{theirs.map(item)}</ul>
              </Section>
            )}
            {closed.length > 0 && (
              <details open={chosen?.status === 'closed'}>
                <summary className="w-fit cursor-pointer rounded-md px-1 py-2 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  Kapatılanlar ({closed.length})
                </summary>
                <ul className="mt-2 divide-y overflow-hidden rounded-lg border bg-card">{closed.map(item)}</ul>
              </details>
            )}
          </div>
          {selected && (
            <div className={cn('lg:sticky lg:top-20', !chosen && 'hidden lg:block')}>
              <TicketThread
                key={selected.ticket_id}
                ticketId={selected.ticket_id}
                subject={selected.subject}
                workspaceName={selected.workspace_name}
                openedBy={selected.opened_by}
                category={ticketCategoryLabel(selected.category)}
                statusLabel={ticketStatusLabel(selected.status)}
                statusVariant={ticketStatusVariant(selected.status)}
                closed={selected.status === 'closed'}
              />
            </div>
          )}
        </div>
      )}

      {metrics && metrics.tickets > 0 && (
        <Section title="Son 90 gün" description="İlk yanıt: talebin açılmasından ilk ekip yanıtına kadar geçen süre">
          <KpiGroup columns={3}>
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
          </KpiGroup>
        </Section>
      )}
    </div>
  )
}
