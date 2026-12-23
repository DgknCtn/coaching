import type { WorkspaceRow } from '@iz/shared/admin/types'
import type { Metadata } from 'next'
import Link from 'next/link'
import { Building2 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { DataTable, type Column } from '@/components/shared/data-table'
import { PageHeader } from '@/components/shared/page-header'
import { createClient } from '@/lib/supabase/server'
import { formatKurusShort } from '@/lib/billing/pricing'
import { daysLeft, planLabel, workspaceStatusLabel } from '@/lib/plans'
import { formatDateTr, formatRelativeTr } from '@/lib/format'
import { auditActionLabel } from '@/lib/audit'
import { SectionUnavailable } from '@/components/shared/section-unavailable'
import { CUSTOMER_VIEWS, customerView } from '@/lib/admin/customer-view'
import { cn } from '@/lib/utils'
import { workspaceFlags } from '@/lib/admin/workspace-flags'

export const metadata: Metadata = { title: 'Müşteriler' }
export const dynamic = 'force-dynamic'

// ÇALIŞMA ALANI LİSTESİ VE ÖZET.
//
// ============================================================
// ÖĞRENCİ VERİSİ YOK — YALNIZ SAYI
//
// Bu ekranda öğrenci ADI, ödevi ya da ilerlemesi görünmüyor; yalnız KAÇ
// öğrencisi olduğu. Öğrenci sayısı bir faturalama bilgisidir, öğrencinin
// kim olduğu değil — ve o veri reşit olmayan kişilere ait.
//
// Kısıt arayüzde değil `admin_list_workspaces` RPC'sinde: fonksiyon o
// alanları zaten döndürmüyor. Arayüzde saklamak, veriyi tarayıcıya
// göndermiş olmak demekti.
// ============================================================
//
// ============================================================
// "NE VAR" DEĞİL "NE OLUYOR"
//
// Panel önceden bir veritabanı sayımıydı: kaç kayıt var. Hangi müşterinin
// ürünü gerçekten kullandığı, kimin ödemesi yarıda kaldığı, hangi
// denemenin bitmek üzere olduğu görünmüyordu — yani paneli açan kişi
// "şimdi ne yapmalıyım" sorusunun cevabını alamıyordu. 062 ile gelen
// son aktivite, bekleyen ödeme ve plan süresi alanları bunun için var.
// ============================================================


interface ActivityRow {
  id: string
  workspace_id: string
  workspace_name: string
  action: string
  created_at: string
}

// Filtre seçenekleri. Değerler DB'deki enum'larla birebir; adres
// çubuğundan gelen bilinmeyen bir değer sorguya HİÇ geçmiyor.
const STATUS_OPTIONS = [
  { value: 'active', label: 'Aktif' },
  { value: 'suspended', label: 'Askıda' },
  { value: 'archived', label: 'Arşivlendi' },
]

const PLAN_OPTIONS = [
  { value: 'trial', label: 'Deneme' },
  { value: 'licensed', label: 'Plan aktif' },
  { value: 'institution', label: 'Kurumsal' },
]

const PARTNER_OPTIONS = [
  { value: 'with', label: 'Partnerli' },
  { value: 'without', label: 'Partnersiz' },
]

const LIMIT = 200

export default async function AdminCustomers({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string
    durum?: string
    plan?: string
    partner?: string
    gorunum?: string
  }>
}) {
  const supabase = await createClient()
  const { q, durum, plan, partner, gorunum } = await searchParams

  // FİLTRE SQL TARAFINDA: sayfa 200 kayıt çekiyor, filtreyi burada
  // uygulamak 200'den fazla çalışma alanı olduğu gün sessizce yanlış
  // sonuç verirdi. Bilinmeyen değer parametreye hiç geçmiyor —
  // adres çubuğuna elle yazılan bir şey sorguyu boşa düşürmesin.
  const statusFilter = STATUS_OPTIONS.some((o) => o.value === durum) ? durum : null
  const planFilter = PLAN_OPTIONS.some((o) => o.value === plan) ? plan : null
  const partnerFilter = PARTNER_OPTIONS.some((o) => o.value === partner) ? partner : null

  const [workspacesRes, activityRes] =
    await Promise.all([
      supabase.rpc('admin_list_workspaces', {
        p_search: q || null,
        p_limit: LIMIT,
        p_status: statusFilter,
        p_plan: planFilter,
        p_partner: partnerFilter,
      }),
      supabase.rpc('admin_recent_activity', { p_limit: 20 }),
    ])

  const all = (workspacesRes.data ?? []) as unknown as WorkspaceRow[]
  const view = CUSTOMER_VIEWS.find((v) => v.value === gorunum)?.value ?? null
  const rows = view ? customerView(all, view) : all
  const activity = (activityRes.data ?? []) as unknown as ActivityRow[]
  const filtered = !!(statusFilter || planFilter || partnerFilter || q || view)

  // Partner kolonu boşken tabloyu seyreltiyordu: hiçbir kayıtta partner
  // yoksa kolon hiç çizilmiyor.
  const hasPartner = rows.some((r) => r.partner_code)

  const viewHref = (v: string | null) => {
    const p = new URLSearchParams()
    for (const [k, val] of Object.entries({ q, durum: statusFilter, plan: planFilter, partner: partnerFilter, gorunum: v })) if (val) p.set(k, val)
    const qs = p.toString()
    return qs ? `/admin/musteriler?${qs}` : '/admin/musteriler'
  }

  const columns: Column<WorkspaceRow>[] = [
    {
      key: 'workspace',
      header: 'Çalışma Alanı',
      // Etiketler kurala dayalı ve yazılı (lib/admin/workspace-flags);
      // renk yalnız tarama hızı için, anlamı metin taşıyor.
      render: (r) => {
        const flags = workspaceFlags(r)
        return (
          <div className="min-w-0">
            <span className="font-medium">{r.workspace_name}</span>
            {flags.length > 0 && (
              <ul className="mt-1 flex flex-wrap gap-1">
                {flags.map((f) => (
                  <li key={f.text}>
                    <Badge variant={f.tone === 'destructive' ? 'destructive' : 'warning'}>
                      {f.text}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      },
    },
    {
      key: 'owner',
      header: 'Sahip',
      hideBelow: 'md',
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate">{r.owner_name ?? '—'}</p>
          {r.owner_email && (
            <p className="truncate text-xs text-muted-foreground">{r.owner_email}</p>
          )}
        </div>
      ),
    },
    {
      key: 'students',
      header: 'Öğrenci',
      align: 'right',
      render: (r) => (
        <span className="tabular-nums">
          {r.active_students}
          {r.student_limit != null && (
            <span className="text-muted-foreground"> / {r.student_limit}</span>
          )}
        </span>
      ),
    },
    {
      key: 'plan',
      header: 'Plan',
      hideBelow: 'lg',
      render: (r) => {
        if (r.plan === 'trial') return <span className="text-muted-foreground">Deneme</span>
        if (r.license_student_count != null) {
          return (
            <span className="tabular-nums">
              {r.license_student_count} öğrenci
              {r.license_months != null && ` · ${r.license_months} ay`}
            </span>
          )
        }
        return <span className="text-muted-foreground">—</span>
      },
    },
    {
      key: 'status',
      header: 'Durum',
      render: (r) => {
        // Çalışma alanı askıya alınmış/arşivlenmişse plan bilgisi
        // ikincil: önce erişim durumu söylenmeli.
        if (r.status !== 'active') {
          return <Badge variant="destructive">{workspaceStatusLabel(r.status)}</Badge>
        }
        if (r.plan === 'trial') return <Badge variant="info">Deneme</Badge>
        if (r.plan === 'licensed') return <Badge variant="success">Plan aktif</Badge>
        return <Badge variant="neutral">{planLabel(r.plan)}</Badge>
      },
    },
    {
      key: 'ends',
      header: 'Bitiş',
      hideBelow: 'sm',
      render: (r) => {
        const endsAt = r.plan === 'trial' ? r.trial_ends_at : r.license_ends_at
        const left = daysLeft(endsAt)
        if (left === null) return <span className="text-muted-foreground">—</span>
        if (left <= 0) {
          return <span className="text-destructive-foreground">Doldu</span>
        }
        return (
          <div className="tabular-nums">
            <p>{formatDateTr(endsAt)}</p>
            <p
              className={
                left <= 3 ? 'text-xs text-warning-foreground' : 'text-xs text-muted-foreground'
              }
            >
              {left} gün
            </p>
          </div>
        )
      },
    },
    {
      key: 'usage',
      header: 'Son 7 Gün',
      hideBelow: 'md',
      render: (r) => (
        <div className="tabular-nums">
          <p>{r.homework_7d} ödev</p>
          <p className="text-xs text-muted-foreground">
            {r.active_students > 0
              ? `${r.active_students_7d} / ${r.active_students} öğrenci teslim etti`
              : 'öğrenci yok'}
          </p>
        </div>
      ),
    },
    {
      key: 'activity',
      header: 'Öğretmen Girişi',
      hideBelow: 'lg',
      render: (r) => (
        <div>
          <p className="text-muted-foreground">
            {r.teacher_last_login_at ? formatRelativeTr(r.teacher_last_login_at) : 'kayıt yok'}
          </p>
          <p className="text-xs text-muted-foreground">
            son işlem {formatRelativeTr(r.last_activity_at)}
          </p>
        </div>
      ),
    },
    {
      key: 'revenue',
      header: 'Tahsilat',
      align: 'right',
      render: (r) => (
        <div className="tabular-nums">
          <p>{r.total_paid_kurus > 0 ? formatKurusShort(r.total_paid_kurus) : '—'}</p>
          {r.pending_order_kurus > 0 && (
            <p className="text-xs text-warning-foreground">
              {formatKurusShort(r.pending_order_kurus)} bekliyor
            </p>
          )}
        </div>
      ),
    },
  ]

  if (hasPartner) {
    columns.push({
      key: 'partner',
      header: 'Partner',
      hideBelow: 'lg',
      render: (r) =>
        r.partner_code ? (
          <code className="text-xs">{r.partner_code}</code>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    })
  }

  return (
    <div className="space-y-8">
      {/* BAŞLIK (067): üç yönetim sayfasının hiçbirinde h1 yoktu. Sekme
          şeridi hangi sayfada olunduğunu artık gösteriyor ama sayfanın
          bir adı olması ayrı bir gerek: ekran okuyucu belge yapısını
          başlıklardan çıkarıyor ve sekmelerden önce onu okuyor. */}
      <PageHeader
        title="Müşteriler"
        subtitle="Çalışma alanları, planları, kullanım durumu ve tahsilat"
        className="mb-8"
      />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Çalışma Alanları</CardTitle>
        </CardHeader>
        <CardContent>
          {/* Arama ve filtreler sunucu tarafında: tek GET formu,
              JavaScript gerektirmiyor ve adres çubuğunda paylaşılabilir
              bir sonuç bırakıyor. Seçim değişince form kendiliğinden
              gönderilmiyor — "Uygula" düğmesi, üç filtreyi tek istekte
              birleştirmeyi mümkün kılıyor. */}
          <nav aria-label="Hazır görünümler" className="mb-4 flex flex-wrap gap-2">
            {[{ value: null, label: 'Tümü' }, ...CUSTOMER_VIEWS].map((v) => {
              const active = v.value === view
              const count = v.value ? customerView(all, v.value).length : all.length
              return (
                <Link
                  key={v.label}
                  href={viewHref(v.value)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors',
                    active ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted'
                  )}
                >
                  {v.label}
                  {!workspacesRes.error && <span className="tabular-nums opacity-80">{count}</span>}
                </Link>
              )
            })}
          </nav>
          <form method="get" className="mb-4 flex flex-wrap items-end gap-2">
            {view && <input type="hidden" name="gorunum" value={view} />}
            <input
              type="search"
              name="q"
              defaultValue={q ?? ''}
              placeholder="Çalışma alanı, ad ya da e-posta ara…"
              aria-label="Çalışma alanı ara"
              className="h-9 w-full max-w-xs rounded-md border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />

            <FilterSelect
              name="durum"
              label="Durum"
              value={statusFilter}
              options={STATUS_OPTIONS}
            />
            <FilterSelect name="plan" label="Plan" value={planFilter} options={PLAN_OPTIONS} />
            <FilterSelect
              name="partner"
              label="Partner"
              value={partnerFilter}
              options={PARTNER_OPTIONS}
            />

            <button
              type="submit"
              className="h-9 rounded-md border border-input bg-card px-3 text-sm font-medium transition-colors hover:bg-muted"
            >
              Uygula
            </button>

            {filtered && (
              <Link
                href="/admin/musteriler"
                className="h-9 px-2 text-sm leading-9 text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                Temizle
              </Link>
            )}
          </form>

          {!workspacesRes.error && all.length >= LIMIT && (
            <p className="mb-3 text-sm text-muted-foreground">İlk {LIMIT} çalışma alanı listeleniyor. Aradığınızı görmüyorsanız arama ya da filtre kullanın.</p>
          )}
          {workspacesRes.error ? (
            <SectionUnavailable title="Müşteri listesi alınamadı" retryHref="/admin/musteriler" />
          ) : (
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(r) => r.workspace_id}
            rowHref={(r) => `/admin/calisma-alanlari/${r.workspace_id}`}
            rowLabel={(r) => `${r.workspace_name} detayına git`}
            empty={{
              icon: Building2,
              title: 'Kayıt bulunamadı',
              description: q
                ? 'Aramanızla eşleşen bir çalışma alanı yok.'
                : filtered
                  ? 'Bu görünümde ya da filtrede çalışma alanı yok.'
                  : 'Henüz çalışma alanı oluşturulmamış.',
            }}
          />
          )}
        </CardContent>
      </Card>

      {/* SON AKTİVİTELER: audit_events zaten yazılıyordu ama hiçbir
          yönetim ekranı okumuyordu. Akış yalnız çalışma alanı adını,
          eylemi ve zamanı gösterir — eylemin ayrıntısı (detail) hiç
          okunmuyor. */}
      {activity.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Son aktiviteler</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {activity.map((a) => (
                <li
                  key={a.id}
                  className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2 text-sm"
                >
                  <span className="min-w-0">
                    <Link
                      href={`/admin/calisma-alanlari/${a.workspace_id}`}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {a.workspace_name}
                    </Link>{' '}
                    <span className="text-muted-foreground">{auditActionLabel(a.action)}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatRelativeTr(a.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

/** Filtre açılırı — üçü de aynı görünüyor, üç kez yazmaya gerek yok. */
function FilterSelect({
  name,
  label,
  value,
  options,
}: {
  name: string
  label: string
  value: string | null | undefined
  options: { value: string; label: string }[]
}) {
  return (
    <select
      name={name}
      defaultValue={value ?? ''}
      aria-label={`${label} filtresi`}
      className="h-9 rounded-md border border-input bg-card px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <option value="">{label}: tümü</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}
