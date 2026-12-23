import type { AuthEventRow, AuthSummaryRow as SummaryRow, SuspiciousRow } from '@iz/shared/admin/types'
import type { Metadata } from 'next'
import { ShieldAlert, ShieldCheck, ShieldX, Users, Globe, Trash2, Radio } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { PageHeader } from '@/components/shared/page-header'
import { Section } from '@/components/shared/section'
import { SectionUnavailable } from '@/components/shared/section-unavailable'
import { EmptyState } from '@/components/shared/empty-state'
import { DataTable, type Column } from '@/components/shared/data-table'
import { createClient } from '@/lib/supabase/server'
import { authEventLabel } from '@/lib/auth-audit'
import { formatRelativeTr } from '@/lib/format'
import { eventTone, shortUserAgent, locationLabel } from '@/lib/auth-event-display'
import { SecurityFilters } from './security-filters'
import Link from 'next/link'
import { KpiCard, KpiGroup } from '@/components/admin/kpi-card'
import { TrendChart } from '@/components/admin/charts/trend-chart'
import { dayLabel, type DayRow, type SystemStatus } from '@/lib/admin/types'

export const metadata: Metadata = { title: 'Güvenlik' }
export const dynamic = 'force-dynamic'

// GÜVENLİK — yönetim görünümü (089/090).
//
// NE CEVAPLAR: kim, ne zaman, nereden girdi; kim giremedi; hangi kaynak
// birden çok hesaba yükleniyor.
//
// FİLTRE VE SAYFALAMA SUNUCUDA. Bu tablo zamanla en büyük tablolardan
// biri olacak — her giriş bir satır. Tamamını çekip istemcide süzmek,
// panelin birkaç ay içinde kullanılamaz hâle gelmesi demekti.
//
// "KİM ONLINE" HENÜZ YOK: doğru kaynak Supabase'in `auth.sessions`
// tablosu ve ona okuma yetkisi verilmedi. Varsayımla sorgu yazmaktansa
// eksik bırakmak doğru — bu projede bir kez, çalışma zamanında patlayan
// ama migration sırasında görünmeyen bir SQL (083) tam olarak böyle
// üretildi.

const PAGE_SIZE = 50



interface ActiveUserRow {
  profile_id: string
  actor_name: string | null
  workspace_id: string | null
  workspace_name: string | null
  son_giris: string
  ip: string | null
  country: string | null
  city: string | null
  user_agent: string | null
}

interface CountryRow {
  country: string | null
  success: number
  failed: number
  accounts: number
}


/** Adres çubuğuna elle yazılan bir değer sorguyu boşa düşürmesin. */
const EVENT_TYPES = [
  'login.success',
  'login.failed',
  'login.rate_limited',
  'logout',
  'password_reset_requested',
  'password_changed',
  'register',
  'session_revoked',
] as const

export default async function AdminSecurityPage({
  searchParams,
}: {
  searchParams: Promise<{ tur?: string; q?: string; sayfa?: string }>
}) {
  const supabase = await createClient()
  const { tur, q, sayfa } = await searchParams

  const eventType = EVENT_TYPES.includes(tur as (typeof EVENT_TYPES)[number]) ? tur! : null
  const page = Math.max(Number.parseInt(sayfa ?? '1', 10) || 1, 1)

  const [
    summaryRes,
    eventsRes,
    suspiciousRes,
    activeRes,
    seriesRes,
    countriesRes,
    systemRes,
  ] = await Promise.all([
      supabase.rpc('admin_auth_summary', { p_hours: 24 }),
      supabase.rpc('admin_auth_events', {
        p_limit: PAGE_SIZE,
        p_offset: (page - 1) * PAGE_SIZE,
        p_event_type: eventType,
        p_search: q || null,
        p_since: null,
      }),
      supabase.rpc('admin_auth_suspicious', { p_hours: 168, p_limit: 20 }),
      supabase.rpc('admin_active_users', { p_hours: 12 }),
      // Yönetim 7/8: 30 günlük eğilim, ülke dağılımı, PIN kilidi, temizlik.
      supabase.rpc('admin_timeseries', { p_days: 30 }),
      supabase.rpc('admin_login_countries', { p_days: 30 }),
      supabase.rpc('admin_system_status'),
    ])

  const series = seriesRes.error ? null : ((seriesRes.data ?? []) as unknown as DayRow[])
  const countries = countriesRes.error ? null : ((countriesRes.data ?? []) as CountryRow[])
  const system = systemRes.error ? null : (systemRes.data as unknown as SystemStatus)
  const lastPurge = system?.cron.find((c) => c.job === 'purge-auth-events') ?? null

  const summary = ((summaryRes.data ?? []) as SummaryRow[])[0]
  const events = (eventsRes.data ?? []) as AuthEventRow[]
  const suspicious = (suspiciousRes.data ?? []) as SuspiciousRow[]
  const active = (activeRes.data ?? []) as ActiveUserRow[]

  // Toplam HER SATIRDA geliyor (090): ayrı bir COUNT sorgusu farklı bir
  // anda çalışıp sayfalamayla tutarsız bir toplam verebilirdi.
  const total = events[0]?.toplam ?? 0
  const pageCount = Math.max(Math.ceil(total / PAGE_SIZE), 1)

  const tiles: React.ComponentProps<typeof KpiCard>[] = [
    { label: 'Başarılı giriş', value: summary?.basarili ?? 0, icon: ShieldCheck },
    { label: 'Başarısız deneme', value: summary?.basarisiz ?? 0, icon: ShieldX, tone: summary?.basarisiz ? 'warning' : 'default' },
    { label: 'Engellenen', value: summary?.engellenen ?? 0, icon: ShieldAlert, tone: summary?.engellenen ? 'destructive' : 'default' },
    { label: 'Farklı hesap', value: summary?.farkli_hesap ?? 0, icon: Users },
    { label: 'Farklı kaynak', value: summary?.farkli_kaynak ?? 0, icon: Globe },
  ]

  const columns: Column<AuthEventRow>[] = [
    {
      key: 'zaman',
      header: 'Zaman',
      render: (r) => (
        <span className="whitespace-nowrap text-sm text-muted-foreground">
          {formatRelativeTr(r.created_at)}
        </span>
      ),
    },
    {
      key: 'olay',
      header: 'Olay',
      render: (r) => <Badge variant={eventTone(r.event_type)}>{authEventLabel(r.event_type)}</Badge>,
    },
    {
      key: 'kisi',
      header: 'Kişi',
      render: (r) => (
        <span className="text-sm">
          {r.actor_name ?? <span className="text-muted-foreground">Tanınmayan hesap</span>}
        </span>
      ),
    },
    {
      key: 'alan',
      header: 'Çalışma alanı',
      hideBelow: 'lg',
      render: (r) => (
        <span className="text-sm text-muted-foreground">{r.workspace_name ?? '—'}</span>
      ),
    },
    {
      key: 'ip',
      header: 'IP',
      hideBelow: 'md',
      render: (r) => (
        <span className="font-mono text-xs tabular-nums">
          {r.ip ?? <span className="text-muted-foreground">saklama süresi doldu</span>}
        </span>
      ),
    },
    {
      key: 'konum',
      header: 'Konum',
      hideBelow: 'lg',
      render: (r) => <span className="text-sm text-muted-foreground">{locationLabel(r)}</span>,
    },
    {
      key: 'cihaz',
      header: 'Cihaz',
      hideBelow: 'lg',
      render: (r) => (
        <span className="text-sm text-muted-foreground">{shortUserAgent(r.user_agent)}</span>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Güvenlik"
        subtitle="Giriş hareketleri, kaynak adresler ve şüpheli denemeler."
      />

      {summaryRes.error ? <SectionUnavailable title="Son 24 saatin özeti alınamadı" retryHref="/admin/guvenlik" /> : (
        <Section title="Son 24 saat">
          <KpiGroup columns={5}>
            {tiles.map((t) => (
              <KpiCard key={t.label} {...t} />
            ))}
          </KpiGroup>
        </Section>
      )}

      {/* SAKLAMA SÜRESİ GÖRÜNÜR: 90 günü geçmiş ama hâlâ adres taşıyan
          satır varsa temizlik çalışmamış demektir. Sessizce birikmesi,
          KVKK taahhüdünün sessizce ihlali olurdu. Temizlik 122'den beri
          her gece cron'la çalışıyor; sonucu Sistem sekmesinde. */}
      {summary && summary.temizlenecek_ip > 0 && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4">
          <Trash2 className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-500" />
          <div className="text-sm">
            <p className="font-medium">Saklama süresi dolmuş kayıt var</p>
            <p className="text-muted-foreground">
              {summary.temizlenecek_ip} kayıtta 90 günü geçmiş adres/cihaz bilgisi hâlâ duruyor.
              Gece temizliği çalışmamış olabilir: son çalışma ve sonucu{' '}
              <Link href="/admin/sistem" className="underline underline-offset-2">
                Sistem
              </Link>{' '}
              sekmesinde.
            </p>
          </div>
        </div>
      )}

      <Section
        title="Şüpheli hareket"
        description="Son 7 günde birden çok hesaba dokunan ya da başarısız deneme üreten kaynaklar."
      >
        {suspiciousRes.error ? (
          <div className="p-4">
            <SectionUnavailable title="Şüpheli hareketler alınamadı" retryHref="/admin/guvenlik" />
          </div>
        ) : suspicious.length === 0 ? (
          <EmptyState
            compact
            className="rounded-lg border bg-card"
            icon={ShieldCheck}
            title="Şüpheli hareket yok"
            description="Son 7 günde birden çok hesaba yüklenen ya da başarısız deneme üreten bir kaynak görülmedi."
          />
        ) : (
          <DataTable
            columns={suspiciousColumns}
            rows={suspicious}
            rowKey={(r) => r.ip_hash}
          />
        )}
      </Section>

      <Section title="Giriş kayıtları" description={eventsRes.error ? undefined : `${total} kayıt`}>
        <SecurityFilters selectedType={eventType} search={q ?? ''} />

        {eventsRes.error ? (
          <SectionUnavailable title="Giriş kayıtları alınamadı" retryHref="/admin/guvenlik" />
        ) : (
        <DataTable
          columns={columns}
          rows={events}
          rowKey={(r) => r.id}
          empty={{
            compact: true,
            icon: ShieldCheck,
            title: 'Kayıt yok',
            description:
              q || eventType
                ? 'Bu filtreye uyan bir hareket bulunamadı.'
                : 'Henüz giriş hareketi kaydedilmedi.',
          }}
        />
        )}

        {pageCount > 1 && (
          <Pagination page={page} pageCount={pageCount} tur={eventType} q={q ?? ''} />
        )}
      </Section>

      <Section
        title="Şu an aktif"
        description="Son 12 saatte giriş yapmış ve çıkış yapmamış kullanıcılar."
      >
        {/* BU BİR YAKLAŞIKLIK VE BUNU SÖYLÜYORUZ.
            Kesin cevap Supabase'in auth.sessions tablosunda; oraya okuma
            yetkisi verilmediği için burada auth_events'ten türetiliyor.
            Sekmeyi kapatan ama çıkış yapmayan kullanıcı bir süre listede
            kalır. Yaklaşık olduğunu söyleyen bir ekran, kesin olduğunu
            ima eden yanlış bir ekrandan iyidir. */}
        {activeRes.error ? (
          <div className="p-4">
            <SectionUnavailable title="Açık oturumlar alınamadı" retryHref="/admin/guvenlik" />
          </div>
        ) : active.length === 0 ? (
          <EmptyState
            compact
            className="rounded-lg border bg-card"
            icon={Radio}
            title="Aktif kullanıcı yok"
            description="Son 12 saatte açık kalmış bir oturum görünmüyor."
          />
        ) : (
          <>
            <DataTable columns={activeColumns} rows={active} rowKey={(r) => r.profile_id} />
            <p className="pt-3 text-xs text-muted-foreground">
              Bu liste giriş/çıkış kayıtlarından türetiliyor: sekmesini kapatan ama çıkış
              yapmayan kullanıcı bir süre daha görünür. Oturumun sunucuda gerçekten açık
              olup olmadığı burada ölçülmüyor.
            </p>
          </>
        )}
      </Section>

      <Section title="Son 30 gün" description="Günlük giriş denemeleri; saklama ve kilit durumu">
        <div className="space-y-4">
          <KpiGroup columns={2}>
            <KpiCard
              label="Saklama temizliği"
              value={lastPurge ? formatRelativeTr(lastPurge.started_at) : system ? 'hiç çalışmadı' : '—'}
              hint={
                lastPurge
                  ? lastPurge.ok
                    ? `başarılı · ${lastPurge.affected ?? 0} kayıt temizlendi`
                    : 'son çalışma başarısız'
                  : undefined
              }
              tone={lastPurge && lastPurge.ok === false ? 'destructive' : 'default'}
              href="/admin/sistem"
            />
            <KpiCard
              label="Kilitli PIN hesabı"
              value={system ? system.pin_locked : '—'}
              hint="çok sayıda hatalı PIN denemesi"
              tone={system && system.pin_locked > 0 ? 'warning' : 'default'}
            />
          </KpiGroup>
          {series ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {(
                [
                  ['Başarılı giriş', 'logins'],
                  ['Başarısız giriş', 'failed_logins'],
                ] as const
              ).map(([title, key]) => (
                <div key={key} className="rounded-lg border bg-card p-4">
                  <p className="mb-2 flex items-baseline justify-between gap-2 text-sm font-medium">
                    {title}
                    <span className="text-xs font-normal tabular-nums text-muted-foreground">
                      toplam {series.reduce((s, d) => s + Number(d[key]), 0).toLocaleString('tr-TR')}
                    </span>
                  </p>
                  <TrendChart
                    title={title}
                    kind="line"
                    data={series.map((d) => ({ label: dayLabel(d.day), value: Number(d[key]) }))}
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Eğilim verisi alınamadı.</p>
          )}
        </div>
      </Section>

      <Section title="Ülkelere göre" description="Son 30 gün; yalnız sayı (IP ya da kişi yok)" variant="card">
        {!countries ? (
          <p className="p-4 text-sm text-muted-foreground">Ülke dağılımı alınamadı.</p>
        ) : countries.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">Son 30 günde giriş denemesi yok.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="px-4 py-2 font-medium">Ülke</th>
                <th className="px-4 py-2 text-right font-medium">Başarılı</th>
                <th className="px-4 py-2 text-right font-medium">Başarısız</th>
                <th className="hidden px-4 py-2 text-right font-medium sm:table-cell">Hesap</th>
              </tr>
            </thead>
            <tbody>
              {countries.map((c) => (
                <tr key={c.country ?? '-'} className="border-b last:border-0">
                  <td className="px-4 py-2">
                    {c.country ?? <span className="text-muted-foreground">Bilinmiyor</span>}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{c.success}</td>
                  <td
                    className={
                      c.failed > 0
                        ? 'px-4 py-2 text-right font-medium tabular-nums text-destructive-foreground'
                        : 'px-4 py-2 text-right tabular-nums text-muted-foreground'
                    }
                  >
                    {c.failed}
                  </td>
                  <td className="hidden px-4 py-2 text-right tabular-nums text-muted-foreground sm:table-cell">
                    {c.accounts}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>
    </div>
  )
}

const activeColumns: Column<ActiveUserRow>[] = [
  {
    key: 'kisi',
    header: 'Kişi',
    render: (r) => <span className="text-sm font-medium">{r.actor_name ?? '—'}</span>,
  },
  {
    key: 'alan',
    header: 'Çalışma alanı',
    hideBelow: 'md',
    render: (r) => (
      <span className="text-sm text-muted-foreground">{r.workspace_name ?? '—'}</span>
    ),
  },
  {
    key: 'giris',
    header: 'Giriş',
    render: (r) => (
      <span className="whitespace-nowrap text-sm text-muted-foreground">
        {formatRelativeTr(r.son_giris)}
      </span>
    ),
  },
  {
    key: 'ip',
    header: 'IP',
    hideBelow: 'md',
    render: (r) => (
      <span className="font-mono text-xs tabular-nums">
        {r.ip ?? <span className="font-sans text-muted-foreground">—</span>}
      </span>
    ),
  },
  {
    key: 'konum',
    header: 'Konum',
    hideBelow: 'lg',
    render: (r) => <span className="text-sm text-muted-foreground">{locationLabel(r)}</span>,
  },
  {
    key: 'cihaz',
    header: 'Cihaz',
    hideBelow: 'lg',
    render: (r) => (
      <span className="text-sm text-muted-foreground">{shortUserAgent(r.user_agent)}</span>
    ),
  },
]

const suspiciousColumns: Column<SuspiciousRow>[] = [
  {
    key: 'kaynak',
    header: 'Kaynak',
    render: (r) => (
      <span className="font-mono text-xs tabular-nums">
        {r.ornek_ip ?? (
          <span className="font-sans text-muted-foreground">
            adres saklama süresi doldu
          </span>
        )}
      </span>
    ),
  },
  {
    key: 'hesap',
    header: 'Hesap',
    align: 'right',
    render: (r) => (
      <span className={r.hesap_sayisi > 1 ? 'font-semibold text-amber-600 dark:text-amber-500' : ''}>
        {r.hesap_sayisi}
      </span>
    ),
  },
  {
    key: 'basarisiz',
    header: 'Başarısız',
    align: 'right',
    render: (r) => (
      <span className={r.basarisiz > 0 ? 'font-semibold text-destructive' : 'text-muted-foreground'}>
        {r.basarisiz}
      </span>
    ),
  },
  {
    key: 'engellenen',
    header: 'Engellenen',
    align: 'right',
    hideBelow: 'sm',
    render: (r) => (
      <span className={r.engellenen > 0 ? 'font-semibold text-destructive' : 'text-muted-foreground'}>
        {r.engellenen}
      </span>
    ),
  },
  {
    key: 'basarili',
    header: 'Başarılı',
    align: 'right',
    hideBelow: 'md',
    render: (r) => <span className="text-muted-foreground">{r.basarili}</span>,
  },
  {
    key: 'ulke',
    header: 'Ülke',
    hideBelow: 'lg',
    render: (r) => <span className="text-sm text-muted-foreground">{r.ulkeler ?? '—'}</span>,
  },
  {
    key: 'son',
    header: 'Son hareket',
    render: (r) => (
      <span className="whitespace-nowrap text-sm text-muted-foreground">
        {formatRelativeTr(r.son_olay)}
      </span>
    ),
  },
]

/**
 * Sayfalama — bağlantı olarak.
 *
 * Düğme değil BAĞLANTI: sayfa numarası adres çubuğunda durmalı ki
 * yönetici bir kaydı ekip arkadaşına gönderebilsin ve geri tuşu
 * beklendiği gibi çalışsın.
 */
function Pagination({
  page,
  pageCount,
  tur,
  q,
}: {
  page: number
  pageCount: number
  tur: string | null
  q: string
}) {
  const href = (p: number) => {
    const params = new URLSearchParams()
    if (tur) params.set('tur', tur)
    if (q) params.set('q', q)
    if (p > 1) params.set('sayfa', String(p))
    const qs = params.toString()
    return `/admin/guvenlik${qs ? `?${qs}` : ''}`
  }

  return (
    <nav
      className="flex items-center justify-between gap-3 pt-4 text-sm"
      aria-label="Sayfalar"
    >
      {page > 1 ? (
        <a className="text-primary underline-offset-4 hover:underline" href={href(page - 1)}>
          ← Önceki
        </a>
      ) : (
        <span className="text-muted-foreground">← Önceki</span>
      )}

      <span className="text-muted-foreground tabular-nums">
        Sayfa {page} / {pageCount}
      </span>

      {page < pageCount ? (
        <a className="text-primary underline-offset-4 hover:underline" href={href(page + 1)}>
          Sonraki →
        </a>
      ) : (
        <span className="text-muted-foreground">Sonraki →</span>
      )}
    </nav>
  )
}
