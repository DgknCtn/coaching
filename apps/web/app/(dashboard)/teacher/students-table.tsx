'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { MoreHorizontal, Users } from 'lucide-react'
import { toast } from 'sonner'
import type { TrailDay } from '@iz/shared/week-trail'
import { type NoticeKind, type StudentStatus } from '@/lib/student-status'
import { StudentStatusBadge } from '@/components/shared/student-status-badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { DataTable, type Column } from '@/components/shared/data-table'
import { SearchInput } from '@/components/shared/search-input'
import { SegmentedField } from '@/components/shared/segmented-field'
import { ProgressRing, type RingTone } from '@/components/shared/progress-ring'
import { WeekTrail } from '@/components/shared/week-trail'
import { buildFollowUpMessage } from '@/lib/share-text'
import { cn } from '@/lib/utils'
import { Initial } from './student-updates'
import { formatPercent } from '@/lib/format'

/**
 * Dashboard öğrenci tablosu (R7-01 §5).
 *
 * NEDEN İSTEMCİ BİLEŞENİ: hedef ekranda tablonun üstünde arama kutusu ve
 * durum filtresi var. Süzme sunucuya taşınsaydı her harfte bir gidiş
 * dönüş olurdu; liste zaten tamamı indirilmiş ve en fazla birkaç yüz
 * satır (finance-table.tsx ile aynı gerekçe).
 *
 * HESAP BURADA DEĞİL: durum eşikleri, saat farkları ve bildirim sinyali
 * SUNUCUDA hesaplanıp hazır satır olarak geliyor. `computeStudentStatus`
 * istemciye taşınsaydı aynı eşikler iki yerde yaşar ve istemcinin saati
 * kaymış bir kullanıcıda tablo başkasının gördüğünden farklı okunurdu.
 */

export interface DashboardRow {
  id: string
  name: string
  /** "12. Sınıf · AYT" — sunucuda birleştirildi. */
  meta: string | null

  weeklyTotal: number
  weeklySubmitted: number
  weeklyPercent: number

  /** Haftanın yedi günü; bu haftaya değen iş yoksa null. */
  trail: TrailDay[] | null

  noticeLabel: string
  noticeKind: NoticeKind

  /** Sunucuda biçimlendirilmiş: "Bugün 20:00" / "Cuma 18:00". */
  contactLabel: string | null
  contactKindLabel: string | null
  contactIsToday: boolean

  /** Uzun süredir çalışma hareketi yok: hazır mesaj satır menüsünde. */
  silent: boolean

  status: StudentStatus
  /** Durumun gerekçeleri (computeStudentStatus.signals); yolunda ise boş. */
  signals: string[]
}

type StatusFilter = 'hepsi' | 'dikkat' | 'yolunda'

const FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'hepsi', label: 'Hepsi' },
  { value: 'dikkat', label: 'Dikkat' },
  { value: 'yolunda', label: 'Yolunda' },
]

/**
 * Satır menüsü — YALNIZ GEZİNME.
 *
 * Buradan hiçbir şey yazılmıyor. Dashboard "sıradaki müdahaleyi
 * belirleyen operasyon ekranı"; tek tıkla durum değiştiren bir menü,
 * öğretmenin öğrenciyi açmadan karar vermesini teşvik ederdi.
 */
async function copyFollowUp(name: string) {
  try {
    await navigator.clipboard.writeText(buildFollowUpMessage(name))
    toast.success('Mesaj kopyalandı. WhatsApp grubundan gönderebilirsiniz.')
  } catch {
    toast.error('Kopyalanamadı. Metni elle yazmanız gerekebilir.')
  }
}

function RowMenu({ studentId, studentName, silent }: { studentId: string; studentName: string; silent: boolean }) {
  const base = `/teacher/students/${studentId}`
  const links = [
    { href: `${base}/homework/new`, label: 'Ödev Ver' },
    { href: `${base}/haftalik-akis`, label: 'Haftalık Akış' },
    { href: `${base}/gorusmeler`, label: 'Görüşmeler' },
    { href: `${base}/report`, label: 'Rapor' },
  ]

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`${studentName} işlemleri`}
            // SATIRIN TAMAMI ZATEN BİR BAĞLANTI (DataTable rowHref).
            // Tıklama yayılmazsa menü açılırken öğrenci detayına da
            // gidilirdi.
            onClick={(e) => {
              e.stopPropagation()
              e.preventDefault()
            }}
          >
            <MoreHorizontal className="size-4" />
          </Button>
        }
      />
      <DropdownMenuContent align="end">
        {links.map((link) => (
          <DropdownMenuItem key={link.href} render={<Link href={link.href} />}>
            {link.label}
          </DropdownMenuItem>
        ))}
        {silent && <DropdownMenuItem onClick={() => void copyFollowUp(studentName)}>Hatırlatma mesajını kopyala</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Geçersiz ?durum= değeri güvenli varsayılana düşer (B12). */
function parseFilter(value: string | null): StatusFilter {
  return FILTER_OPTIONS.some((o) => o.value === value) ? (value as StatusFilter) : 'hepsi'
}

/** Halka durumun rengini taşır; anlam "Neden burada" sütununda yazılı. */
const RING_TONE: Partial<Record<StudentStatus, RingTone>> = { mudahale: 'destructive', geride: 'warning', takip_et: 'warning' }

export function StudentsTable({
  rows,
  today,
  trailsKnown = true,
}: {
  rows: DashboardRow[]
  /** Sunucudaki bugün (YYYY-AA-GG): iz iki tarafta aynı çizilir. */
  today: string
  /** İz sorgusu düştüyse false: "bu hafta iş yok" denmez. */
  trailsKnown?: boolean
}) {
  // B12 · ARAMA VE FİLTRE URL'DE. Öğrenci detayından geri dönüldüğünde
  // öğretmen süzdüğü listeyi kaybetmiyor. `replace` kullanılıyor: her
  // harf geçmişe yeni bir adım eklemesin.
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [query, setQueryState] = useState(() => searchParams.get('ara') ?? '')
  const [filter, setFilterState] = useState<StatusFilter>(() =>
    parseFilter(searchParams.get('durum'))
  )

  function syncUrl(nextQuery: string, nextFilter: StatusFilter) {
    const params = new URLSearchParams(searchParams.toString())
    if (nextQuery.trim() === '') params.delete('ara')
    else params.set('ara', nextQuery)
    if (nextFilter === 'hepsi') params.delete('durum')
    else params.set('durum', nextFilter)
    const qs = params.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }
  function setQuery(value: string) {
    setQueryState(value)
    syncUrl(value, filter)
  }
  function setFilter(value: StatusFilter) {
    setFilterState(value)
    syncUrl(query, value)
  }

  const visible = useMemo(() => {
    // Türkçe arama: "İ"/"ı" çiftleri yüzünden `toLowerCase()` tek başına
    // yanlış eşleşir ("İzel".toLowerCase() → "i̇zel"). Locale'li sürüm
    // kullanılıyor.
    const q = query.trim().toLocaleLowerCase('tr')
    return rows.filter((row) => {
      if (q !== '' && !row.name.toLocaleLowerCase('tr').includes(q)) return false
      if (filter === 'yolunda') return row.status === 'yolunda'
      if (filter === 'dikkat') return row.status !== 'yolunda'
      return true
    })
  }, [rows, query, filter])

  const columns: Column<DashboardRow>[] = [
    {
      key: 'student',
      header: 'Öğrenci',
      render: (s) => (
        <div className="flex items-center gap-3">
          <Initial name={s.name} />
          <div className="min-w-0">
            <p className="font-medium">{s.name}</p>
            {s.meta && <p className="mt-0.5 text-xs text-muted-foreground">{s.meta}</p>}
            {(s.noticeKind === 'check_in_late' || s.noticeKind === 'note') && (
              <p className={cn('mt-0.5 text-xs', s.noticeKind === 'check_in_late' ? 'font-medium text-warning-foreground' : 'text-muted-foreground')}>
                {s.noticeLabel}
              </p>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Neden burada',
      render: (s) => (
        <div className="space-y-1">
          <StudentStatusBadge status={s.status} />
          {/* B02: rozetin NEDENİ satırda görünür. İlki yazılır, kalanı
              sayıyla belirtilir; tamamı title ve ekran okuyucuda. */}
          {s.signals.length > (s.status === 'plan_yok' ? 1 : 0) && (
            <p className="max-w-72 text-xs whitespace-normal text-muted-foreground" title={s.signals.join(' · ')}>
              {s.signals[0]}
              {s.signals.length > 1 && (
                <>
                  <span aria-hidden="true"> +{s.signals.length - 1}</span>
                  <span className="sr-only">. {s.signals.slice(1).join('. ')}</span>
                </>
              )}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'trail',
      header: 'Haftanın izi',
      hideBelow: 'lg',
      render: (s) =>
        s.trail ? <WeekTrail days={s.trail} today={today} size="sm" /> : <span className="text-sm text-muted-foreground">{trailsKnown ? 'Bu hafta iş yok' : '—'}</span>,
    },
    {
      key: 'contact',
      header: 'Sonraki ders',
      hideBelow: 'sm',
      render: (s) =>
        s.contactLabel === null ? (
          <span className="text-sm text-muted-foreground">Planlanmadı</span>
        ) : (
          <div className="text-sm">
            <p className={cn(s.contactIsToday && 'font-semibold')}>{s.contactLabel}</p>
            <p className="text-xs text-muted-foreground">{s.contactKindLabel}</p>
          </div>
        ),
    },
    {
      key: 'submitted',
      header: 'Hafta',
      hideBelow: 'sm',
      align: 'right',
      render: (s) => {
        if (s.weeklyTotal === 0) return <span className="text-muted-foreground">—</span>
        const done = s.weeklySubmitted >= s.weeklyTotal
        return (
          <span className="flex items-center justify-end gap-2">
            <span className={cn('text-xs tabular-nums max-sm:hidden', done ? 'text-success-foreground' : 'text-muted-foreground')}>
              {s.weeklySubmitted}/{s.weeklyTotal}
            </span>
            <ProgressRing value={s.weeklyPercent} tone={done ? 'success' : (RING_TONE[s.status] ?? 'success')} />
            <span className="sr-only">
              Bu hafta {s.weeklyTotal} çalışmanın {s.weeklySubmitted} tanesi teslim edildi, {formatPercent(s.weeklyPercent)}
            </span>
          </span>
        )
      },
    },
    {
      key: 'menu',
      header: <span className="sr-only">İşlemler</span>,
      align: 'right',
      className: 'w-10',
      render: (s) => <RowMenu studentId={s.id} studentName={s.name} silent={s.silent} />,
    },
  ]

  const filtering = query.trim() !== '' || filter !== 'hepsi'

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3 px-4 pt-4">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Öğrenci ara…"
          ariaLabel="Öğrenci ara"
          className="w-full sm:w-64"
        />
        <SegmentedField
          label="Durum"
          options={FILTER_OPTIONS}
          value={filter}
          onChange={setFilter}
        />
      </div>

      {/* SÜZÜLMÜŞ LİSTE KAÇ SATIR GÖSTERİYOR, SÖYLENİR. Aksi hâlde
          filtre açık unutulduğunda öğretmen eksik listeyi tam liste
          sanardı. */}
      {filtering && (
        <p className="px-4 text-xs text-muted-foreground">
          {rows.length} öğrenciden {visible.length} tanesi gösteriliyor.
        </p>
      )}

      <DataTable
        columns={columns}
        rows={visible}
        rowKey={(s) => s.id}
        rowHref={(s) => `/teacher/students/${s.id}`}
        rowLabel={(s) => `${s.name} detayına git`}
        empty={
          filtering
            ? {
                icon: Users,
                title: 'Aramaya uyan öğrenci yok',
                description: 'Farklı bir ad deneyin ya da durum filtresini kaldırın.',
              }
            : {
                icon: Users,
                title: 'Henüz öğrenci yok',
                description: 'İlk öğrencinizi ekleyerek takibe başlayın.',
                action: { label: 'Öğrenci Ekle', href: '/teacher/students/new' },
              }
        }
      />
    </div>
  )
}
