import type { Metadata } from 'next'
import Link from 'next/link'
import { unitLabel } from '@/lib/unit-labels'
import { ResourceMap } from './resource-map'
import { ResourcePlanCard } from './plan-card'
import { notFound } from 'next/navigation'
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleDashed,
  Hourglass,
  PenLine,
  Target,
} from 'lucide-react'
import { getTeacherContext } from '@/lib/workspace'
import { loadBookMap } from '@/lib/book-map'
import { loadKeepActiveTopicIds } from '@/lib/topic-overrides'
import { loadWorkspaceScopes } from '@/lib/student-scopes'
import { resolveInterimScope, resolvePlanScope } from '@/lib/plan-scope'
import { formatPercent } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/shared/empty-state'
import { MetricTiles } from '@/components/shared/metric-tiles'
import { PageHeader } from '@/components/shared/page-header'
import { ProgressBar } from '@/components/shared/progress-bar'
import { PlanTempoCard } from '@/components/shared/plan-tempo-card'
import { Section } from '@/components/shared/section'
import { TargetCard } from './target-card'
import { VideoPreference } from './video-preference'

export const metadata: Metadata = { title: 'Kitap' }

export const dynamic = 'force-dynamic'

export default async function StudentBookDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ studentId: string; bookId: string }>
  /** Hangi ekrandan gelindi — geri okunun hedefi (R7 §7.2). */
  searchParams: Promise<{ from?: string }>
}) {
  const { studentId, bookId } = await params
  const { from } = await searchParams
  const { supabase, workspaceId } = await getTeacherContext()

  const { data: student } = await supabase
    .from('students')
    .select('id, full_name, grade_level, exam_type, status')
    .eq('id', studentId)
    .eq('workspace_id', workspaceId)
    .single()

  if (!student || student.status === 'archived') notFound()

  // Durumlar Kitap Haritası ile aynı yükleyiciden gelir; bu sayfa ile harita
  // aynı test için aynı aktif durumu göstermek zorunda (R3 v2 "Tutarlılık").
  //
  // R5.1: Bekliyor ve Hedef Tamamlandı durumundaki kaynaklar da açılabilmeli.
  // loadBookMap'in varsayılanı yalnız 'active' olduğu için o kaynaklara
  // Kaynak Planı'ndan tıklandığında bu sayfa notFound() veriyordu.
  //
  // Aidiyet kontrolü de buradan gelir: loadBookMap zaten student_id ve
  // workspace_id ile süzüyor, sonuç boşsa kitap bu öğrenciye atanmamıştır.
  // Önceden bu kontrol student_book_progress_view üzerinden yapılıyordu ama
  // o view yalnız status='active' satırları döndürdüğü için Bekliyor ve
  // Hedef Tamamlandı kaynakları açılamıyordu.
  // Öğrencinin TÜM kaynakları tek çağrıda gelir: hem bu sayfanın verisi hem
  // de kaynaklar arası önceki/sonraki gezinmesi aynı kümeden türer. Ayrı bir
  // sorgu açmak, iki listenin (harita ve gezinme) ayrışması riskini getirirdi.
  const [allBooks, keepActiveTopicIds, workspaceScopes] = await Promise.all([
    loadBookMap(supabase, {
      workspaceId,
      studentId,
      statuses: ['active', 'pending', 'paused', 'completed'],
    }),
    // Bölüm satırı menüsündeki "Aktif Tut" toggle'ının yönü (041 §6.5).
    loadKeepActiveTopicIds(supabase, { workspaceId, studentId }),
    // Ders / Kapsam seçicisi (M1.0-01 §1.3).
    loadWorkspaceScopes(supabase, { workspaceId }),
  ])

  const bookIndex = allBooks.findIndex(b => b.bookId === bookId)
  const book = bookIndex === -1 ? undefined : allBooks[bookIndex]

  if (!book) notFound()


  // Sil mi arşivle mi (M1.0-01 §1.2): ödev kalemi veya resmi tamamlama
  // varsa kaynak kullanılmıştır. Kural 133'teki assignment_is_used'da.
  const { data: isUsedData, error: isUsedError } = await supabase.rpc('assignment_is_used', {
    p_assignment_id: book.assignmentId,
  })
  // Okunamazsa güvenli taraf: kullanılmış say (yalnız arşiv sunulur).
  const isUsed = isUsedError ? true : Boolean(isUsedData)

  const previousBook = bookIndex > 0 ? allBooks[bookIndex - 1] : null
  const nextBook = bookIndex < allBooks.length - 1 ? allBooks[bookIndex + 1] : null

  // Plan matematiği hedef kapsamından beslenir (R4 §5). Hedef yoksa kapsam
  // tüm kitaptır ve değerler view'inkiyle birebir aynı kalır.
  const scope = resolvePlanScope(book)
  const interim = resolveInterimScope(book)
  const totalTests = scope.totalUnits
  const completedTests = scope.completedUnits
  const pendingApprovalCount = book.sections.reduce(
    (sum, s) => sum + s.tests.filter(t => t.state === 'pending_approval').length,
    0
  )
  const overdueCount = book.sections.reduce(
    (sum, s) => sum + s.tests.filter(t => t.state === 'overdue').length,
    0
  )
  const percentage =
    totalTests === 0 ? 0 : Math.round((completedTests / totalTests) * 100)

  // AÇILIŞ BAĞLAMI KORUNUR (R7 §7.2): Kaynak Planı'ndan açılan detaydan
  // geri dönüş Kaynak Planı'na, Kitaplar'dan açılan Kitaplar'a gider.
  // Geri oku öğretmeni Genel Bakış'a fırlatmamalı — sırayla birkaç kaynağı
  // gözden geçirirken her seferinde listeye yeniden gitmek gerekiyordu.
  // Parametre yoksa bugünkü davranış (öğrenci kökü) korunur.
  // Önceki/sonraki kaynak gezinmesi de bağlamı taşır: üç kaynak ileri
  // gidip geri okuna basınca öğretmen yine geldiği listeye dönmeli.
  const contextQuery = from === 'kaynak-plani' || from === 'kitaplar' ? `?from=${from}` : ''

  const backHref =
    from === 'kaynak-plani'
      ? `/teacher/students/${studentId}/goals`
      : from === 'kitaplar'
      ? `/teacher/students/${studentId}?sekme=kitaplar`
      : `/teacher/students/${studentId}`

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6 md:p-8">
      <PageHeader
        backHref={backHref}
        title={`${student.full_name} › ${book.title}`}
        subtitle={[book.subject, book.publisher].filter(Boolean).join(' · ')}
        badges={
          // R6-16: canonical değer level_exam; exam_type yalnız fallback.
          book.levelExam || book.examType ? (
            <Badge variant="neutral">{book.levelExam || book.examType}</Badge>
          ) : undefined
        }
        action={
          <Button
            size="sm"
            render={
              <Link href={`/teacher/students/${studentId}/homework/new?book=${book.bookId}`} />
            }
          >
            <PenLine />
            Bu kitapta çalış
          </Button>
        }
      />

      <MetricTiles
        className="xl:grid-cols-5"
        metrics={[
          {
            label: `Planlanan ${unitLabel(book.trackingMode)}`,
            value: totalTests,
            icon: Target,
            hint: scope.scopeType === 'whole_book' ? 'Tüm kitap' : scope.label,
          },
          {
            label: 'Tamamlanan',
            value: completedTests,
            tone: 'success',
            // Halka plana göre tamamlanmayı gösterir; kitabın geneli aşağıda
            // ayrı satırda kalır (R6-04 kabul #34).
            progress: percentage,
          },
          {
            label: 'Onay Bekleyen',
            value: pendingApprovalCount,
            tone: 'info',
            icon: Hourglass,
          },
          {
            label: 'Süresi Geçen',
            value: overdueCount,
            tone: 'destructive',
            icon: CircleAlert,
          },
          {
            label: 'Kalan',
            value: Math.max(0, totalTests - completedTests),
            tone: 'warning',
            icon: CircleDashed,
          },
        ]}
      />

      {/* Kaynaklar arası gezinme: öğretmen aynı öğrencinin kitapları arasında
          listeye dönmeden geçebilmeli. Tek kaynak varsa şerit gösterilmez. */}
      {allBooks.length > 1 && (
        <div className="flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-2.5">
          <Button
            size="sm"
            variant="ghost"
            aria-label={previousBook ? `Önceki kaynak: ${previousBook.title}` : 'Önceki kaynak yok'}
            disabled={!previousBook}
            render={
              previousBook ? (
                <Link
                  href={`/teacher/students/${studentId}/books/${previousBook.bookId}${contextQuery}`}
                />
              ) : undefined
            }
          >
            <ChevronLeft />
            <span className="hidden sm:inline">
              {previousBook ? previousBook.title : 'Önceki'}
            </span>
          </Button>

          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
            {bookIndex + 1} / {allBooks.length} kaynak
          </span>

          <Button
            size="sm"
            variant="ghost"
            aria-label={nextBook ? `Sonraki kaynak: ${nextBook.title}` : 'Sonraki kaynak yok'}
            disabled={!nextBook}
            render={
              nextBook ? (
                <Link href={`/teacher/students/${studentId}/books/${nextBook.bookId}${contextQuery}`} />
              ) : undefined
            }
          >
            <span className="hidden sm:inline">{nextBook ? nextBook.title : 'Sonraki'}</span>
            <ChevronRight />
          </Button>
        </div>
      )}

      <div className="space-y-2 rounded-lg border bg-card p-4">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">
            {completedTests} / {totalTests} {unitLabel(book.trackingMode)} tamamlandı
          </span>
          <span className="font-medium tabular-nums">{formatPercent(percentage)}</span>
        </div>
        <ProgressBar value={percentage} label={`${book.title} ilerlemesi`} />
        <p className="text-xs text-muted-foreground">
          Hedef kapsamı: {scope.label}
          {scope.targetEndDate &&
            ` · ${new Date(scope.targetEndDate).toLocaleDateString('tr-TR')}`}
        </p>
        {/* Kapsam kitabın tamamı değilse iki yüzde ayrı gösterilir: plan
            bitmiş olabilir ama kitap hâlâ bitmemiştir (R6-04 kabul #34). */}
        {scope.scopeType !== 'whole_book' && (
          <p className="text-xs text-muted-foreground">
            Kitabın geneli: {scope.bookCompletedUnits} / {scope.bookTotalUnits}{' '}
            {unitLabel(book.trackingMode)} · {formatPercent(scope.bookPercentage)}
          </p>
        )}
      </div>

      <Section
        title="Plan ve tempo"
        description="Hedef tarihe göre konum ve bugün gereken ortalama tempo."
      >
        <PlanTempoCard
          bookTitle={book.title}
          startDate={scope.startDate}
          targetEndDate={scope.targetEndDate}
          totalUnits={totalTests}
          completedUnits={completedTests}
          trackingMode={book.trackingMode}
        />
      </Section>

      <Section
        title="Kaynak planı"
        description="Bu kaynağın öğrencinin planındaki durumu ve rolü."
      >
        <ResourcePlanCard
          studentId={studentId}
          book={book}
          scopes={workspaceScopes}
          isUsed={isUsed}
          backHref={backHref}
        />
      </Section>

      <Section
        title="Hedefler"
        description="Kaynak Hedefi nihai kapsam ve tarihtir; güncel tempo her zaman ondan hesaplanır. Ara Hedef kısa menzillidir ve Kaynak Hedefini değiştirmez."
      >
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <TargetCard studentId={studentId} book={book} kind="resource" />
          <TargetCard studentId={studentId} book={book} kind="interim" />
        </div>
        {interim && (
          <p className="mt-3 text-xs text-muted-foreground">
            Ara hedef kapsamı: {interim.label} · {interim.completedUnits} /{' '}
            {interim.totalUnits} {unitLabel(book.trackingMode)} · {formatPercent(interim.percentage)}
            {interim.targetEndDate &&
              ` · ${new Date(interim.targetEndDate).toLocaleDateString('tr-TR')}`}
          </p>
        )}
      </Section>

      <Section
        title="Video kaynakları"
        description="Video plan temposuna dahil edilmez; öğrenci onayı gerekmez."
      >
        <VideoPreference studentId={studentId} book={book} />
      </Section>

      <Section
        title="Kaynak Haritası"
        description="Bu öğrencinin bu kitaptaki durumu. Ödev verme, onaylama ve düzeltme işlemleri tek Kitap Haritasında yapılır."
      >
        {book.sections.length === 0 ? (
          <div className="rounded-lg border bg-card">
            <EmptyState
              icon={BookOpen}
              title="Bu kitapta aktif test yok"
              description="Kitaba bölüm ve test ekledikten sonra ilerleme burada görünür."
            />
          </div>
        ) : (
          <ResourceMap
            studentId={studentId}
            book={book}
            keepActiveTopicIds={[...keepActiveTopicIds]}
          />
        )}
      </Section>
    </div>
  )
}
