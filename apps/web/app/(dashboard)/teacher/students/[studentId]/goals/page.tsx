import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AlertTriangle, BookOpen, CheckCircle2, Gauge, LayoutGrid } from 'lucide-react'
import { getTeacherContext } from '@/lib/workspace'
import { loadBookMap, type BookMapBook } from '@/lib/book-map'
import { resolvePlanScope, type PlanScope } from '@/lib/plan-scope'
import { calculatePlanPace, calculatePlanTempo } from '@/lib/plan-pace'
import {
  bookPlanGroup,
  bookPlanStatusLabel,
  bookRoleLabel,
} from '@/lib/resource-plan'
import { resolvePlanDeviation, type PlanDeviation } from '@/lib/resource-status'
import {
  emptyResourceWeekSignal,
  loadResourceWeekSignals,
  type ResourceWeekSignal,
} from '@/lib/weekly-resource-signal'
import {
  groupByScope,
  loadStudentScopes,
  loadWorkspaceScopes,
  UNASSIGNED_SCOPE_KEY,
} from '@/lib/student-scopes'
import { courseLayout, interleaveColumns } from '@/lib/academic-tasks'
import { loadCourseLayout } from '@/lib/academic-tasks-load'
import { perWeekLabel, unitLabel } from '@/lib/unit-labels'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { ProgressBar } from '@/components/shared/progress-bar'
import { MetricTiles } from '@/components/shared/metric-tiles'
import { ArchivedResources, type ArchivedResource } from './archived-resources'
import { LinkTabs } from '@/components/shared/link-tabs'
import { ExplainerCards, type ExplainerCard } from '@/components/shared/explainer-cards'
import { loadAssignableBooks } from '@/lib/assignable-books'
import { AssignBookDialog } from '../assign-book-dialog'

export const metadata: Metadata = { title: 'Kitap planı' }

// Öğrenci Kaynak Planı (R5.1 + R7 Kaynak Mimarisi).
//
// Cevapladığı soru: "Bu kaynakları NASIL ve NE ZAMAN kullanıyoruz?"
// Envanter sorusu ("hangi kaynaklar var?") Kitaplar ekranına aittir; iki
// ekran aynı bilgiyi TEKRAR ETMEZ (§4.3 görev ayrımı).
//
// R7'DE DEĞİŞEN — ekran artık kart listesi değil, DERS BAZLI KOMPAKT
// KONTROL EKRANI:
//
//   önce: her kaynak büyük bir kart, iki uzun progress bar, alt alta
//         istiflenmiş. 10-30 kaynakta öğretmen dersler arası durumu ve
//         haftalık teması tarayarak buluyordu.
//   şimdi: ders/kapsam blokları + satır başına sekiz alan. Tempo, plan
//         durumu ve "bu hafta çalışma verildi" sinyali AYNI SATIRDA.
//
// ÜST ÖZET HAFTALIK KARAR EKSENİNDE (§5.1): kapsam toplamları yerine
// "kaç kaynak aktif, kaçından bu hafta çalışma verildi, hangi alan boş,
// haftalık tempo ne". "Kitap kapsamı" kartı kaldırıldı — fiziksel kapsam
// kitap detayında yaşamaya devam ediyor.

export const dynamic = 'force-dynamic'

/**
 * §5.2: "Sadece aktifler" filtresi bekleyenleri gizler, "Tümü" gösterir.
 * Revize 3.0.2 G1: sayfa "Sadece aktifler" ile AÇILIR — çalışma hep aktif
 * kitaplar üzerinden; "Tümü" ?view=all ile.
 */
const VIEW_KEYS = ['all', 'active', 'unassigned'] as const
type ViewKey = (typeof VIEW_KEYS)[number]

const EXPLAINERS: ExplainerCard[] = [
  {
    title: 'Plan durumu nasıl üretilir?',
    description:
      'Etiket ham ilerleme yüzdesinden değil, hedefe yetişmek için bugün gereken temponun planlanan tempoya oranından çıkar.',
    items: [
      { text: 'Planlanan tempo kaynak hedefinden; gerekli tempo kalan kapsam ve kalan süreden hesaplanır.' },
      { text: 'Hedef kapsam tüm kitap değilse hesap yalnız seçili kapsam üzerinden yapılır.' },
      { text: 'Bekleyen ve başlangıç tarihi gelmemiş kaynaklarda plan durumu üretilmez.', tone: 'negative' },
    ],
  },
  {
    title: 'Bu hafta çalışma verildi mi?',
    items: [
      { text: 'Yeşil tik, o kaynaktan bu hafta çalışma verildiğini gösterir.', tone: 'positive' },
      { text: '0 çalışma "eksik" ya da "tamamlanmadı" demek değildir; öğretmen bilinçli olarak daha az verebilir.' },
      { text: 'Açık ödev ayrı gösterilir. Geçmiş haftadan kalan iş bu haftanın hesabından düşülmez.' },
    ],
  },
  {
    title: 'Neler tempoya girmez?',
    items: [
      { text: 'Bekleyen ve başlangıç tarihi gelmemiş kaynaklar haftalık genel tempoya katılmaz.', tone: 'negative' },
      { text: 'Onay bekleyen çalışma plan hesabına girmez.', tone: 'negative' },
      { text: 'Video kaynakları plan temposuna dahil edilmez.', tone: 'negative' },
      { text: 'Ara Hedef, Kaynak Hedefinin kapsamını veya tarihini değiştirmez.' },
    ],
  },
]

/** Bir kaynağın ekranda gereken tüm türetilmiş değerleri. */
interface ResourceRowData {
  book: BookMapBook
  scopeId: string | null
  scope: PlanScope
  plannedPacePerWeek: number | null
  requiredPacePerWeek: number | null
  deviation: PlanDeviation
  /**
   * EK-07: kitap detayındaki plan farkının kısa biçimi ("10 sayfa önde").
   * Detayla AYNI hesap (calculatePlanPace), aynı kapsam (resolvePlanScope)
   * ve aynı birim; hesaplanamıyorsa null.
   */
  paceShort: string | null
  signal: ResourceWeekSignal
  /** Aktif VE başlangıcı gelmiş: haftalık genel tempoya yalnız bunlar girer. */
  countsTowardTempo: boolean
}

export default async function StudentResourcePlanPage({
  params,
  searchParams,
}: {
  params: Promise<{ studentId: string }>
  /** Görünüm filtresi URL'de tutulur: filtreli ekran paylaşılabilir olsun. */
  searchParams: Promise<{ view?: string }>
}) {
  const { studentId } = await params
  const { view } = await searchParams
  const { supabase, workspaceId, activeTerm } = await getTeacherContext()

  const { data: student } = await supabase
    .from('students')
    .select('id, full_name, exam_type, grade_level, status')
    .eq('id', studentId)
    .eq('workspace_id', workspaceId)
    .single()

  if (!student || student.status === 'archived') notFound()

  // Bekliyor ve Hedef Tamamlandı grupları da görünmeli; loadBookMap'in
  // varsayılanı yalnız 'active'dir.
  const [books, scopes, workspaceScopes, signals, archivedRes, layoutMap] = await Promise.all([
    loadBookMap(supabase, {
      workspaceId,
      studentId,
      statuses: ['active', 'pending', 'paused', 'completed'],
    }),
    loadStudentScopes(supabase, { workspaceId, studentId }),
    loadWorkspaceScopes(supabase, { workspaceId }),
    loadResourceWeekSignals(supabase, { workspaceId, studentId }),
    // Arşivlenen kaynaklar (M1.0-01 §1.2) — geri alma bloğu için.
    supabase
      .from('student_book_assignments')
      .select('id, book_id, books(title)')
      .eq('workspace_id', workspaceId)
      .eq('student_id', studentId)
      .eq('status', 'archived')
      .order('updated_at', { ascending: false }),
    // Revize 3.2 S2: Dersler sekmesindeki sütun ve sıra.
    loadCourseLayout(supabase, { studentId }),
  ])

  const archived: ArchivedResource[] = (
    (archivedRes.data ?? []) as {
      id: string
      book_id: string
      books: { title: string } | { title: string }[] | null
    }[]
  ).map(r => ({
    assignmentId: r.id,
    bookId: r.book_id,
    title: (Array.isArray(r.books) ? r.books[0]?.title : r.books?.title) ?? 'Kaynak',
  }))

  // Kaynak eklemek bu ekranın birincil eylemidir: kapsam ve tempo burada
  // okunuyor, eksik kaynak da burada fark ediliyor.
  const availableBooks = await loadAssignableBooks(supabase, {
    workspaceId,
    termId: activeTerm?.id ?? null,
    assignedBookIds: books.map(b => b.bookId),
    studentId,
  })

  const today = new Date()

  const rows: ResourceRowData[] = books.map(book => {
    const scope = resolvePlanScope(book)
    const paceInput = {
      startDate: scope.startDate,
      targetEndDate: scope.targetEndDate,
      totalUnits: scope.totalUnits,
      completedUnits: scope.completedUnits,
      previouslyCompleted: scope.previousUnits,
      trackingMode: book.trackingMode,
    }
    const tempo = calculatePlanTempo(paceInput)

    const group = bookPlanGroup(book.status)
    const started = !scope.startDate || new Date(scope.startDate) <= today

    return {
      book,
      scopeId: book.scopeId,
      scope,
      plannedPacePerWeek: tempo.initialPacePerWeek,
      requiredPacePerWeek: tempo.requiredPacePerWeek,
      deviation: resolvePlanDeviation({
        status: book.status,
        plannedPacePerWeek: tempo.initialPacePerWeek,
        requiredPacePerWeek: tempo.requiredPacePerWeek,
        remainingUnits: tempo.remainingUnits,
        isTargetReached: tempo.isTargetReached,
        startDate: scope.startDate,
        today,
      }),
      paceShort: calculatePlanPace(paceInput).shortPhrase,
      signal: signals.get(book.assignmentId) ?? emptyResourceWeekSignal(),
      countsTowardTempo: group === 'active' && started,
    }
  })

  const groups = groupByScope(rows, scopes)
  const activeRows = rows.filter(r => bookPlanGroup(r.book.status) === 'active')

  // ============================================================
  // Üst özet (§5.1)
  //
  // Dört kart, dört soru: kaç kaynak çalışır durumda, kaçına bu hafta
  // dokunuldu, hangi alan boş kaldı, haftalık yük ne kadar.
  //
  // HAFTALIK GENEL TEMPO yalnız AKTİF ve BAŞLANGICI GELMİŞ kaynaklardan
  // toplanır. Bekleyen bir kaynağın temposunu toplama katmak, öğretmene
  // henüz vermediği bir yükü vermiş gibi gösterirdi.
  //
  // Birim karışabilir (test + sayfa); bu yüzden tek tür yoksa nötr
  // "çalışma" denir (lib/unit-labels.ts ile aynı ilke). Eski sürüm bu
  // durumda tempoyu HİÇ göstermiyordu ("—"); oysa öğretmenin ihtiyacı
  // olan sayı toplam haftalık yüktür, birimin adı değil.
  // ============================================================
  //
  // TOPLAM PLANLANAN TEMPODAN ALINIR, gerekli tempodan değil (§5.1:
  // "yalnız Aktif ve başlangıç tarihi gelmiş kaynakların PLANINDAN
  // oluşur"). Gerekli tempo sapmaya göre şişer; üst kartta onu göstermek
  // haftalık yükü olduğundan büyük gösterirdi. Sapma zaten satır bazında
  // plan durumu rozetiyle okunuyor.
  const tempoRows = rows.filter(r => r.countsTowardTempo)
  const weeklyTempo = tempoRows.reduce((sum, r) => sum + (r.plannedPacePerWeek ?? 0), 0)
  const tempoModes = new Set(tempoRows.map(r => r.book.trackingMode))
  const tempoUnit = tempoModes.size === 1 ? unitLabel([...tempoModes][0]) : 'çalışma'

  const touchedThisWeek = activeRows.filter(r => r.signal.assignedThisWeek > 0).length
  const emptyScopes = groups.filter(g => g.key !== UNASSIGNED_SCOPE_KEY && g.items.length === 0)

  const activeView: ViewKey = VIEW_KEYS.includes(view as ViewKey) ? (view as ViewKey) : 'active'

  const base = `/teacher/students/${studentId}/goals`
  const viewTabs = [
    { key: 'all', label: 'Tümü', href: `${base}?view=all`, count: books.length },
    { key: 'active', label: 'Sadece aktifler', href: base, count: activeRows.length },
    {
      key: 'unassigned',
      label: 'Kaynak atanmayanlar',
      href: `${base}?view=unassigned`,
      count: emptyScopes.length,
    },
  ]

  const assignDialog = (scopeId?: string | null, label?: string) =>
    availableBooks.length > 0 ? (
      <AssignBookDialog
        studentId={studentId}
        books={availableBooks}
        scopes={workspaceScopes}
        defaultScopeId={scopeId ?? null}
        triggerLabel={label}
      />
    ) : undefined

  // "Kaynak atanmayanlar" görünümünde yalnız boş alanlar kalır. "Sadece
  // aktifler"de bekleyenler VE aktif kaynağı olmayan ders grupları gizlenir
  // (Revize 3.0.2 G1: "AYT Biyoloji: 0 aktif" yer kaplıyordu); o alanlar
  // "Tümü" ve "Kaynak atanmayanlar"da görünmeye devam eder.
  const visibleGroups = groups
    .map(g =>
      activeView === 'active'
        ? { ...g, items: g.items.filter(r => bookPlanGroup(r.book.status) === 'active') }
        : g
    )
    .filter(g => (activeView === 'unassigned' ? g.items.length === 0 : activeView === 'active' ? g.items.length > 0 : true))

  // S2: ders kutuları Dersler sekmesindeki sütun ve sırayla. Burada ayrı
  // sıralama ayarı yok. Sütunlar AÇIKÇA ayrı çizilir: "Sadece aktifler" bir
  // dersi gizlediğinde öbür sütun kaymaz, ders geri gelince aynı yerdedir.
  // "Alan atanmamış" en sonda.
  const layout = courseLayout(
    scopes.map(sc => ({
      scopeId: sc.id,
      name: sc.name,
      levelExam: sc.levelExam,
      layoutCol: layoutMap.get(sc.id)?.col ?? null,
      layoutPos: layoutMap.get(sc.id)?.pos ?? null,
    }))
  )
  const pick = (ids: string[]) =>
    ids.map(id => visibleGroups.find(g => g.key === id)).filter((g): g is (typeof visibleGroups)[number] => !!g)
  const leftGroups = pick(layout.left.map(x => x.scopeId))
  const rightGroups = pick(layout.right.map(x => x.scopeId))
  const unassignedGroup = visibleGroups.find(g => g.key === UNASSIGNED_SCOPE_KEY)
  const orderedSingle = [...interleaveColumns({ left: leftGroups, right: rightGroups }), ...(unassignedGroup ? [unassignedGroup] : [])]
  const renderBlock = (group: (typeof visibleGroups)[number]) => (
    <ScopeBlock
      key={group.key}
      studentId={studentId}
      label={group.label}
      rows={group.items}
      // Blok filtre yüzünden mi boş, gerçekten kaynaksız mı?
      // İkisine "Kaynak atanmadı" demek yalan olurdu: bekleyen
      // kaynağı olan bir alan, "Sadece aktifler"de boş görünür.
      hiddenByFilter={(groups.find(g => g.key === group.key)?.items.length ?? 0) - group.items.length}
      assignAction={group.key === UNASSIGNED_SCOPE_KEY ? undefined : assignDialog(group.key, 'Kaynak Ekle')}
    />
  )

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6 md:p-8">
      <PageHeader
        // BAŞLIKTA ÖĞRENCİ ADI YOK (067): ad, sınıf ve sınav rozetleri
        // çalışma masasının üst şeridinde duruyor.
        title="Kitap planı"
        subtitle="Her kaynağın rolü, temposu ve hedef tarihe göre durumu"
        action={assignDialog(null, 'Kaynak Ekle')}
      />

      {books.length > 0 && (
        <MetricTiles
          className="xl:grid-cols-4"
          metrics={[
            {
              label: 'Aktif Kaynak',
              value: activeRows.length,
              icon: BookOpen,
              hint: `Toplam ${books.length} kaynaktan`,
            },
            {
              label: 'Bu Hafta Çalışma Verilen Kaynak',
              value: touchedThisWeek,
              tone: 'success',
              icon: CheckCircle2,
              hint: `${activeRows.length} aktif kaynaktan`,
            },
            {
              label: 'Kaynak Atanmayan Alan',
              value: emptyScopes.length,
              tone: emptyScopes.length > 0 ? 'warning' : 'default',
              icon: AlertTriangle,
              hint: `Toplam ${scopes.length} alan içinde`,
              href: emptyScopes.length > 0 ? `${base}?view=unassigned` : undefined,
            },
            {
              label: 'Haftalık Genel Tempo',
              value: `${roundTempo(weeklyTempo).toLocaleString('tr-TR')} ${tempoUnit}`,
              icon: Gauge,
              // Günlük ortalama haftalık tempodan türetilir; öğretmen için
              // planlama referansıdır, bir kota değildir (§5.1).
              hint: `Günlük ort. ${roundTempo(weeklyTempo / 7).toLocaleString('tr-TR')} ${tempoUnit}`,
            },
          ]}
        />
      )}

      {books.length > 0 && <LinkTabs tabs={viewTabs} activeKey={activeView} />}

      {books.length === 0 && scopes.length === 0 ? (
        <div className="rounded-lg border bg-card">
          <EmptyState
            icon={BookOpen}
            title="Atanmış kaynak yok"
            description="Bu öğrenciye kitap atandığında kitap planı burada görünür."
          />
        </div>
      ) : activeView === 'active' && visibleGroups.length === 0 ? (
        <p className="rounded-lg border bg-card px-4 py-3 text-sm text-muted-foreground">
          Aktif kaynak yok. Bekleyen kaynaklar için <Link href={`${base}?view=all`} className="font-medium text-foreground underline underline-offset-2">Tümü</Link>.
        </p>
      ) : (
        // G2: geniş ekranda iki sütun, dar ekranda tek sütun (bir soldan bir
        // sağdan). Satır dört sütuna indiği için (G3) yarım genişliğe sığar.
        <>
          <div className="space-y-5 xl:hidden">{orderedSingle.map(renderBlock)}</div>
          <div className="hidden items-start gap-5 xl:grid xl:grid-cols-2">
            <div className="space-y-5">
              {leftGroups.map(renderBlock)}
              {unassignedGroup && leftGroups.length <= rightGroups.length ? renderBlock(unassignedGroup) : null}
            </div>
            <div className="space-y-5">
              {rightGroups.map(renderBlock)}
              {unassignedGroup && leftGroups.length > rightGroups.length ? renderBlock(unassignedGroup) : null}
            </div>
          </div>
        </>
      )}

      <ArchivedResources studentId={studentId} items={archived} />

      <ExplainerCards cards={EXPLAINERS} />
    </div>
  )
}

/** Tempo göstergeleri bir ondalık basamakla gösterilir (plan-pace.ts ile aynı). */
function roundTempo(value: number): number {
  return Math.round(value * 10) / 10
}

// ============================================================
// Ders/kapsam bloğu (§5.2)
// ============================================================
function ScopeBlock({
  studentId,
  label,
  rows,
  hiddenByFilter,
  assignAction,
}: {
  studentId: string
  label: string
  rows: ResourceRowData[]
  /** Aktif filtresinin gizlediği kaynak sayısı. */
  hiddenByFilter: number
  assignAction?: React.ReactNode
}) {
  const activeCount = rows.filter(r => bookPlanGroup(r.book.status) === 'active').length
  const touched = rows.filter(
    r => bookPlanGroup(r.book.status) === 'active' && r.signal.assignedThisWeek > 0
  ).length
  const totalThisWeek = rows.reduce((n, r) => n + r.signal.assignedThisWeek, 0)
  // Tempo birimi sütun başlığında BİR KEZ ("sf/hafta" her hücrede iki kez
  // yazıyordu). Grupta farklı takip türleri varsa birim hücreye iner.
  const modes = new Set(rows.map(r => r.book.trackingMode))
  const tempoUnit = modes.size === 1 ? perWeekLabel([...modes][0]) : null

  return (
    <section className="rounded-lg border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <LayoutGrid className="size-4 text-muted-foreground" aria-hidden />
            {label}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {rows.length === 0 ? (
              hiddenByFilter > 0 ? (
                `${hiddenByFilter} kaynak var ancak hiçbiri aktif değil.`
              ) : (
                'Bu alan öğrenci kapsamına dâhil ancak henüz kaynak atanmadı.'
              )
            ) : (
              <>
                {activeCount} aktif kaynak
                {activeCount > 0 && (
                  <>
                    {' · '}
                    {touched}/{activeCount} kaynaktan bu hafta çalışma verildi
                  </>
                )}
                {totalThisWeek > 0 && <> · {totalThisWeek} çalışma</>}
              </>
            )}
          </p>
        </div>
        {assignAction}
      </header>

      {rows.length === 0 ? (
        <p className="flex items-center gap-2 px-4 py-3 text-xs text-warning-foreground">
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
          {hiddenByFilter > 0 ? 'Bu görünümde aktif kaynak yok' : 'Kaynak atanmadı'}
        </p>
      ) : (
        <div className="divide-y">
          {/* Sütun başlıkları yalnız geniş ekranda: dar ekranda her satır
              kendi etiketlerini taşır, iki kez yazmak yer israfı olurdu. */}
          <div className={cn('hidden gap-3 px-4 py-2 text-xs text-muted-foreground lg:grid', ROW_COLS)}>
            <span>Kaynak</span>
            <span>Tempo{tempoUnit ? ` (${tempoUnit})` : ''}</span>
            <span>Bu hafta / Açık</span>
            <span>İlerleme</span>
          </div>
          {rows.map(row => (
            <ResourceRow key={row.book.assignmentId} studentId={studentId} row={row} unitInCell={!tempoUnit} />
          ))}
        </div>
      )}
    </section>
  )
}

// ============================================================
// Kaynak satırı (§5.3 · Revize 3.0.2 G3)
//
// DÖRT SÜTUN: Kaynak · Tempo · Bu hafta / Açık · İlerleme. Rol ve durum
// ayrı sütun değil, kitap adının altında ETİKET; kitap adı kesilmez, iki
// satıra kırılır. Böylece satır yarım genişliğe sığar ve ders grupları
// geniş ekranda iki sütun dizilebilir (G2). Etiketlerin kendisi değişmedi.
// ============================================================
const ROW_COLS = 'lg:grid-cols-[minmax(0,1fr)_7rem_6rem_7rem]'

const tempoNum = (v: number | null) => (v === null ? null : v.toLocaleString('tr-TR'))

function ResourceRow({ studentId, row, unitInCell }: { studentId: string; row: ResourceRowData; unitInCell: boolean }) {
  const { book, scope, deviation, signal } = row
  const role = bookRoleLabel(book.role)
  const group = bookPlanGroup(book.status)
  const active = group === 'active'
  const planned = tempoNum(row.plannedPacePerWeek)
  const required = tempoNum(row.requiredPacePerWeek)

  return (
    <Link
      href={`/teacher/students/${studentId}/books/${book.bookId}?from=kaynak-plani`}
      className={cn('grid gap-x-3 gap-y-2 px-4 py-3 text-xs transition-colors hover:bg-muted/40 lg:items-center', ROW_COLS)}
    >
      <div className="min-w-0">
        <p className="text-sm font-medium leading-snug break-words">{book.title}</p>
        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          {book.publisher && <span>{book.publisher}</span>}
          {role && <Badge variant="secondary">{role}</Badge>}
          {!active ? (
            <Badge variant={group === 'pending' ? 'warning' : 'neutral'}>{bookPlanStatusLabel(book.status)}</Badge>
          ) : deviation.key !== 'not_evaluated' ? (
            // EK-07: rozetin kuralı değişmedi; detaydaki fark rozetin içinde.
            <Badge variant={deviation.tone}>
              {deviation.label}
              {row.paceShort ? ` · ${row.paceShort}` : ''}
            </Badge>
          ) : null}
        </p>
      </div>

      {/* "planlanan → gerekli"; ayrı renk yok, uyarıyı durum etiketi verir.
          Değer yoksa yalnız tire — "— 0" yan yana yazılmaz. */}
      <Field label="Tempo">
        {planned === null && required === null ? (
          <Muted />
        ) : (
          <span className="tabular-nums">
            {planned ?? '—'} → {required ?? '—'}
            {unitInCell && <span className="text-muted-foreground"> {perWeekLabel(book.trackingMode)}</span>}
          </span>
        )}
      </Field>

      {/* §6.3: 0 çalışma NÖTRDÜR; aktif olmayan kaynakta yalnız tire. */}
      <Field label="Bu hafta / Açık">
        {active ? (
          <span className="tabular-nums">
            <span className={signal.assignedThisWeek > 0 ? 'font-medium text-success-foreground' : undefined}>{signal.assignedThisWeek}</span>
            {' / '}
            {signal.openItems}
          </span>
        ) : (
          <Muted />
        )}
      </Field>

      <Field label="İlerleme">
        <span className="tabular-nums">
          {scope.completedUnits.toLocaleString('tr-TR')} / {scope.totalUnits.toLocaleString('tr-TR')}
        </span>
        <ProgressBar className="mt-1" value={scope.percentage} label={`${book.title} plan ilerlemesi`} />
      </Field>
    </Link>
  )
}

/** Dar ekranda etiketi görünür, geniş ekranda sütun başlığına devreder. */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <span className="mr-1.5 text-xs text-muted-foreground lg:hidden">{label}</span>
      {children}
    </div>
  )
}

function Muted() {
  return (
    <span className="text-muted-foreground" aria-label="Değer yok">
      —
    </span>
  )
}
