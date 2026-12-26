import type { AdminActionRow, WorkspaceDetail as Detail } from '@iz/shared/admin/types'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { PageHeader } from '@/components/shared/page-header'
import { createClient } from '@/lib/supabase/server'
import { formatKurus, formatKurusShort } from '@/lib/billing/pricing'
import { daysLeft, planLabel, workspaceStatusLabel } from '@/lib/plans'
import { formatDateTr, formatRelativeTr, formatPercent } from '@/lib/format'
import { auditActionLabel } from '@/lib/audit'
import { Section } from '@/components/shared/section'
import { SectionUnavailable } from '@/components/shared/section-unavailable'
import { KpiCard, KpiGroup } from '@/components/admin/kpi-card'
import { TrendChart } from '@/components/admin/charts/trend-chart'
import { WindowPicker, parseWindow } from '@/components/admin/window-picker'
import { dayLabel, type WorkspaceActivity } from '@/lib/admin/types'
import { adminActionLabel } from '@/lib/admin/action-schemas'
import { ActionsPanel } from './actions-panel'


export const metadata: Metadata = { title: 'Çalışma Alanı' }
export const dynamic = 'force-dynamic'

// MÜŞTERİ 360°.
//
// ============================================================
// NEDEN AYRI BİR EKRAN
//
// Listedeki satır "bu müşteri var" diyor; burası "bu müşteride ne
// oluyor" diyor. Yönetici bir çalışma alanıyla ilgilendiğinde aradığı
// şeyler dağınıktı: planı abonelik tablosunda, ödemeleri sipariş
// listesinde, talepleri destek ekranında, kullanımı hiçbir yerde.
//
// ÖĞRENCİ VERİSİ YOK: yalnız sayı. Sınır arayüzde değil
// `admin_workspace_detail` ve `admin_workspace_activity` (124) RPC'lerinde
// — fonksiyonlar öğrenci adı, ödev ya da mesaj gövdesi döndürmüyor.
// Öğretmenler adıyla görünür (kullanıcı kararı, 27 Eylül 2026).
// ============================================================


const MEMBER_ROLE_LABEL: Record<string, string> = {
  owner: 'Sahip',
  teacher: 'Öğretmen',
}

const WORKSPACE_TYPE_LABEL: Record<string, string> = {
  individual: 'Bireysel',
  institution: 'Kurum',
}

function orderBadge(status: string) {
  if (status === 'paid') return <Badge variant="success">Ödendi</Badge>
  if (status === 'failed') return <Badge variant="destructive">Başarısız</Badge>
  if (status === 'cancelled') return <Badge variant="neutral">İptal edildi</Badge>
  return <Badge variant="warning">Ödeme tamamlanmadı</Badge>
}

export default async function AdminWorkspaceDetail({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>
  searchParams: Promise<{ gun?: string }>
}) {
  const { workspaceId } = await params
  const days = parseWindow((await searchParams).gun, 30)
  const supabase = await createClient()

  // Etkinlik ayrı sorgu: düşerse sayfa değil yalnız o bölümler "alınamadı" der.
  const [{ data, error }, activityRes, actionsRes, storeRes] = await Promise.all([
    supabase.rpc('admin_workspace_detail', { p_workspace_id: workspaceId }),
    supabase.rpc('admin_workspace_activity', { p_workspace_id: workspaceId, p_days: days }),
    supabase.rpc('admin_list_actions', { p_limit: 10, p_offset: 0, p_workspace_id: workspaceId }),
    // 204 uygulanmadıysa hata döner, satır görünmez.
    supabase.from('store_subscriptions').select('store, student_count, months, expires_at, will_renew, is_sandbox').eq('workspace_id', workspaceId).maybeSingle(),
  ])
  const store = storeRes.data
  const adminActions = actionsRes.error ? null : ((actionsRes.data ?? []) as AdminActionRow[])

  // RPC yetkisiz çağrıda exception atıyor; layout zaten admin olmayanı
  // içeri almıyor. Buradaki hata pratikte "böyle bir kayıt yok" demek.
  if (error) {
    return (
      <div>
        <PageHeader title="Çalışma Alanı" backHref="/admin/musteriler" />
        <SectionUnavailable title="Çalışma alanı alınamadı" retryHref={`/admin/calisma-alanlari/${workspaceId}`} />
      </div>
    )
  }
  if (!data) notFound()

  const detail = data as unknown as Detail
  const w = detail.workspace
  const activity = activityRes.error ? null : (activityRes.data as unknown as WorkspaceActivity)
  const selfHref = `/admin/calisma-alanlari/${workspaceId}`
  const windowLabel = days === 365 ? 'son 1 yıl' : `son ${days} gün`
  const actionMax = Math.max(1, ...(activity?.actions ?? []).map((a) => a.total))

  const left = daysLeft(w.plan === 'trial' ? w.trial_ends_at : (detail.license?.ends_at ?? null))

  const panel = {
    workspaceId: w.id,
    workspaceName: w.name,
    plan: w.plan,
    status: w.status,
    trialEndsAt: w.trial_ends_at,
    studentLimit: w.student_limit,
    activeStudents: w.active_students,
    licenseEndsAt: detail.license?.ends_at ?? null,
    licenseStudentCount: detail.license?.student_count ?? null,
  }

  const statusBadge =
    w.status !== 'active' ? (
      <Badge variant="destructive">{workspaceStatusLabel(w.status)}</Badge>
    ) : w.plan === 'trial' ? (
      <Badge variant="info">Deneme</Badge>
    ) : w.plan === 'licensed' ? (
      <Badge variant="success">Plan aktif</Badge>
    ) : (
      <Badge variant="neutral">{planLabel(w.plan)}</Badge>
    )

  return (
    <div>
      <PageHeader
        title={w.name}
        subtitle={detail.owner.name ?? detail.owner.email ?? undefined}
        backHref="/admin/musteriler"
        badges={statusBadge}
        action={<ActionsPanel part="daily" {...panel} />}
      />

      {/* TEK BAKIŞTA: plan, doluluk, para, son hareket. */}
      <KpiGroup columns={5} className="mb-8">
        <KpiCard
          label={w.plan === 'trial' && !detail.license ? 'Deneme bitişi' : 'Plan bitişi'}
          value={left === null ? '—' : left <= 0 ? 'Doldu' : `${left} gün`}
          hint={
            detail.license
              ? `${formatDateTr(detail.license.ends_at)} · ${detail.license.student_count} öğrenci hakkı`
              : w.plan === 'trial'
                ? formatDateTr(w.trial_ends_at)
                : 'aktif plan yok'
          }
          tone={left === null ? 'default' : left <= 3 ? 'destructive' : left <= 14 ? 'warning' : 'default'}
        />
        <KpiCard
          label="Öğrenci"
          value={w.student_limit != null ? `${w.active_students} / ${w.student_limit}` : w.active_students}
          hint={w.student_limit != null && w.active_students >= w.student_limit ? 'limit dolu' : undefined}
          tone={w.student_limit != null && w.active_students >= w.student_limit ? 'warning' : 'default'}
        />
        <KpiCard label="Son hareket" value={formatRelativeTr(w.last_activity_at)} />
        <KpiCard
          label="Tahsilat"
          value={formatKurusShort(detail.totals.paid_kurus)}
          hint={detail.totals.pending_kurus > 0 ? `${formatKurusShort(detail.totals.pending_kurus)} bekliyor` : undefined}
          tone={detail.totals.pending_kurus > 0 ? 'warning' : 'default'}
        />
        <KpiCard
          label="Açık talep"
          value={detail.totals.open_tickets}
          href={detail.totals.open_tickets > 0 ? '/admin/talepler' : undefined}
          tone={detail.totals.open_tickets > 0 ? 'warning' : 'default'}
        />
      </KpiGroup>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <Section title="Hesap" variant="card">
          <dl className="divide-y text-sm">
            <Row label="Sahip" value={detail.owner.name ?? '—'} />
            <Row label="E-posta" value={detail.owner.email ?? '—'} />
            <Row label="Hesap tipi" value={WORKSPACE_TYPE_LABEL[w.type] ?? w.type} />
            <Row label="Kayıt" value={formatDateTr(w.created_at)} />
            {detail.license && <Row label="Plan başlangıcı" value={formatDateTr(detail.license.starts_at)} />}
            {store && (
              <Row
                label={store.store === 'app_store' ? 'App Store aboneliği' : 'Google Play aboneliği'}
                value={`${store.student_count} öğrenci, ${store.months === 12 ? 'yıllık' : 'aylık'} · ${formatDateTr(store.expires_at)} ${store.will_renew ? 'yenilenir' : 'biter'}${store.is_sandbox ? ' · deneme satın alması' : ''}`}
              />
            )}
            <Row label="Partner" value={detail.partner ? `${detail.partner.name} (${detail.partner.code})` : 'Yok'} />
          </dl>
        </Section>
        <Section title="Ödemeler" variant="card">
        {detail.orders.length === 0 ? (
          <p className="px-4 py-3 text-sm text-muted-foreground">Henüz sipariş yok.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Tarih</th>
                  <th className="px-4 py-2 font-medium">Plan</th>
                  <th className="px-4 py-2 font-medium">Tutar</th>
                  <th className="px-4 py-2 font-medium">Durum</th>
                </tr>
              </thead>
              <tbody>
                {detail.orders.map((o) => (
                  <tr key={o.id} className="border-b last:border-0">
                    <td className="px-4 py-2 tabular-nums">{formatDateTr(o.created_at)}</td>
                    <td className="px-4 py-2">
                      {o.student_count} öğrenci · {o.months} ay
                    </td>
                    <td className="px-4 py-2 tabular-nums">{formatKurus(o.gross_kurus)}</td>
                    <td className="px-4 py-2">{orderBadge(o.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* BAŞARISIZ ÖDEMELER: nedeni (billing_orders.failure_reason)
            önceden hiçbir ekranda görünmüyordu. */}
        {activity && activity.failed_orders.length > 0 && (
          <div className="border-t px-4 py-3">
            <p className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">
              Başarısız ödemeler
            </p>
            <ul className="space-y-1.5 text-sm">
              {activity.failed_orders.map((o) => (
                <li key={o.at} className="flex flex-wrap justify-between gap-x-3">
                  <span>
                    <span className="tabular-nums">{formatKurus(o.kurus)}</span>{' '}
                    <span className="text-muted-foreground">
                      · {o.reason ?? 'neden kaydedilmemiş'}
                    </span>
                  </span>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {formatDateTr(o.at)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        </Section>
      </div>

      <div className="mt-10 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-base font-semibold">Kullanım</h2>
          <WindowPicker basePath={selfHref} value={days} />
        </div>

        {activity ? (
          <>
            <Section
              title="Kişiler"
              description="Öğrenci ve veli yalnız sayı olarak görünür. Aktif: son 7 günde teslim eden."
            >
              <KpiGroup columns={4}>
                <KpiCard
                  label="Öğrenci"
                  value={activity.counts.students}
                  hint={`${activity.counts.students_with_account} hesaplı`}
                />
                <KpiCard
                  label="Aktif öğrenci (7 gün)"
                  value={
                    activity.counts.students > 0
                      ? formatPercent(Math.round((activity.counts.active_students_7d / activity.counts.students) * 100))
                      : '—'
                  }
                  hint={`${activity.counts.active_students_7d} / ${activity.counts.students}`}
                />
                <KpiCard label="Veli" value={activity.counts.parents} />
                <KpiCard
                  label="Açık müdahale"
                  value={activity.counts.open_interventions}
                  tone={activity.counts.open_interventions > 0 ? 'warning' : 'default'}
                />
              </KpiGroup>
            </Section>

            <Section title="Ödev akışı" description={`${windowLabel}, günlük`}>
              {activity.daily.every((d) => Number(d.published) + Number(d.submitted) + Number(d.approved) === 0) ? (
                <p className="rounded-lg border bg-card px-4 py-3 text-sm text-muted-foreground">Bu dönemde ödev verilmemiş, teslim ya da onay yok.</p>
              ) : (
              <div className="grid gap-4 lg:grid-cols-3">
                {(
                  [
                    ['Verilen ödev', 'published', 'bar'],
                    ['Öğrenci teslimi', 'submitted', 'line'],
                    ['Öğretmen onayı', 'approved', 'line'],
                  ] as const
                ).map(([title, key, kind]) => (
                  <div key={key} className="rounded-lg border bg-card p-4">
                    <p className="mb-2 flex items-baseline justify-between gap-2 text-sm font-medium">
                      {title}
                      <span className="text-xs font-normal tabular-nums text-muted-foreground">
                        toplam{' '}
                        {activity.daily.reduce((s, d) => s + Number(d[key]), 0).toLocaleString('tr-TR')}
                      </span>
                    </p>
                    <TrendChart
                      title={title}
                      kind={kind}
                      data={activity.daily.map((d) => ({ label: dayLabel(d.day), value: Number(d[key]) }))}
                    />
                  </div>
                ))}
              </div>
              )}
            </Section>

            <Section title="Öğretmenler" variant="card">
              {activity.teachers.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">Aktif öğretmen üyesi yok.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="px-4 py-2 font-medium">Ad</th>
                        <th className="px-4 py-2 font-medium">Rol</th>
                        <th className="px-4 py-2 font-medium">Son giriş</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activity.teachers.map((t) => (
                        <tr key={`${t.email}-${t.role}`} className="border-b last:border-0">
                          <td className="px-4 py-2">
                            <p>{t.name ?? '—'}</p>
                            {t.email && <p className="text-xs text-muted-foreground">{t.email}</p>}
                          </td>
                          <td className="px-4 py-2">{MEMBER_ROLE_LABEL[t.role] ?? t.role}</td>
                          <td className="px-4 py-2 text-muted-foreground">
                            {t.last_login_at ? formatRelativeTr(t.last_login_at) : 'kayıt yok'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>

            {/* EYLEM HACMİ: audit_events'ten yalnız tür ve sayı — ayrıntı
                (detail) fonksiyondan hiç dönmüyor. */}
            <Section title="Eylemler" description={`${windowLabel}, türe göre`} variant="card">
              {activity.actions.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">Bu dönemde kayıtlı eylem yok.</p>
              ) : (
                <ul className="divide-y">
                  {activity.actions.map((a) => (
                    <li
                      key={a.action}
                      className="grid grid-cols-[1fr_auto] items-center gap-x-4 px-4 py-2 text-sm sm:grid-cols-[14rem_1fr_auto]"
                    >
                      <span className="truncate">{auditActionLabel(a.action)}</span>
                      <span aria-hidden className="hidden h-2 rounded-full bg-muted sm:block">
                        <span
                          className="block h-2 rounded-full bg-chart-1"
                          style={{ width: `${(a.total / actionMax) * 100}%` }}
                        />
                      </span>
                      <span className="tabular-nums">{a.total.toLocaleString('tr-TR')}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </>
        ) : (
          <SectionUnavailable title="Kullanım verisi alınamadı" retryHref={selfHref} />
        )}
      </div>

      <Section
        title="Hesabı kapatma"
        description="Erişimi keser ya da veriyi siler. Gerekçe ve çalışma alanının adı istenir."
        className="mt-10"
        variant="card"
        contentClassName="border-destructive-border p-4"
      >
        <ActionsPanel part="danger" {...panel} />
      </Section>

      {adminActions && adminActions.length > 0 && (
        <Section
          title="Yapılan yönetim işlemleri"
          description="Değiştirilemez kayıt"
          className="mt-8"
          action={
            <Link href="/admin/kayit" className="text-sm underline-offset-4 hover:underline">
              Bütün kayıt
            </Link>
          }
        >
            <ul className="divide-y rounded-lg border bg-card text-sm">
              {adminActions.map((a) => (
                <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4 py-2">
                  <span className="min-w-0">
                    <span className="font-medium">{adminActionLabel(a.action)}</span>{' '}
                    <span className="text-muted-foreground">· {a.reason}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {a.actor_name ?? '—'} · {formatRelativeTr(a.created_at)}
                  </span>
                </li>
              ))}
            </ul>
        </Section>
      )}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-4 py-2.5">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right break-words">{value}</dd>
    </div>
  )
}
