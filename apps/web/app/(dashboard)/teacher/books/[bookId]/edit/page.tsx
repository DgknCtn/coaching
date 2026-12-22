import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ArrowRight, BookOpenCheck, GraduationCap, Tags } from 'lucide-react'
import { getTeacherContext } from '@/lib/workspace'
import { Button } from '@/components/ui/button'
import { BookEditForm } from './book-edit-form'
import { loadBookTopicOptions } from '@/lib/book-topic-options'
import { fetchAllRows } from '@/lib/fetch-all'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadCurriculumCatalog } from '@/lib/curriculum-catalog'
import type { CurriculumNode } from '@iz/shared/curriculum-catalog'
import { computeBookCoverage } from '@iz/shared/curriculum-coverage'
import { formatRanges, rangesFromPages } from '@iz/shared/page-ranges'
import { CurriculumPanel, type PanelSection } from './curriculum-panel'
import { CurriculumThemesProvider } from './curriculum-context'
import { EditSteps, parseEditStep } from './edit-steps'
import { SectionTopics } from './section-topics'
import { Badge } from '@/components/ui/badge'
import { unitLabel } from '@/lib/unit-labels'
import { formatPercent } from '@/lib/format'

export const metadata: Metadata = { title: 'Kitabı düzenle' }

export const dynamic = 'force-dynamic'

export default async function BookEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ bookId: string }>
  searchParams: Promise<{ adim?: string }>
}) {
  const { bookId } = await params
  const step = parseEditStep((await searchParams).adim)
  const { supabase, workspaceId } = await getTeacherContext()

  const { data: book } = await supabase
    .from('books')
    // 076: alt bölümlere ayırma yıkıcı bir işlem — bölümün testleri
    // silinip yerine alt bölüm kurulur. Arayüzün düğmeyi kapatabilmesi
    // için hangi testlerin ödevde/tamamlamada kullanıldığı gerekiyor;
    // book_tests altındaki iki gömme bunun için.
    .select(`
      id, title, subject, publisher, exam_type, level_exam, edition_year,
      curriculum_program, resource_type, structure_kind,
      description, status, tracking_mode, video_mode, video_url,
      book_parts(id, title, order_index),
      book_sections(
        id, title, order_index, group_label, theme_label, topic_id,
        part_id, page_start, page_end, parent_section_id, test_start, test_end,
        book_tests(id, page_start, homework_items(id), test_completions(id)),
        book_section_topics(topic_id)
      )
    `)
    .eq('id', bookId)
    .eq('workspace_id', workspaceId)
    .single()

  if (!book || book.status === 'archived') notFound()

  // R7-02 §6.5: yapısal düzenlemenin (takip türü, sayfa aralığı) tek kilit
  // ölçütü kaynakta ilerleme olup olmadığıdır. Ölçüt DB'de book_has_progress
  // içinde; burada yalnız formun neyi kilitleyeceğini bilmek için okunur.
  const { data: hasProgress } = await supabase.rpc('book_has_progress', {
    p_book_id: bookId,
  })

  // Revize Mini 03: sayfa aralığı kilidi artık KİTAP değil BÖLÜM düzeyinde
  // ve tam kilit değil uyarı. Hangi bölümün hangi sayfalarında ödev ya da
  // tamamlama kaydı (geri alınmış dahil) olduğu okunur.
  const [usedByHomework, usedByCompletion] = await Promise.all([
    fetchAllRows<{ book_tests: { section_id: string; order_index: number } | { section_id: string; order_index: number }[] | null }>((from, to) =>
      supabase
        .from('homework_items')
        .select('book_tests!inner(section_id, order_index, book_id)')
        .eq('book_tests.book_id', bookId)
        .order('id')
        .range(from, to)
    ),
    fetchAllRows<{ book_tests: { section_id: string; order_index: number } | { section_id: string; order_index: number }[] | null }>((from, to) =>
      supabase
        .from('test_completions')
        .select('book_tests!inner(section_id, order_index, book_id)')
        .eq('book_tests.book_id', bookId)
        .order('id')
        .range(from, to)
    ),
  ])
  const usedPagesBySection: Record<string, number[]> = {}
  for (const row of [...usedByHomework.data, ...usedByCompletion.data]) {
    const bt = Array.isArray(row.book_tests) ? row.book_tests[0] : row.book_tests
    if (!bt) continue
    const list = (usedPagesBySection[bt.section_id] ??= [])
    if (!list.includes(bt.order_index)) list.push(bt.order_index)
  }

  // Kapsam kademesi + konu listesi (2a) — toplu eşleme ekranıyla ortak.
  const { topics, filtered } = await loadBookTopicOptions(supabase, {
    workspaceId,
    subject: book.subject,
    levelExam: book.level_exam,
  })

  const parts = (book.book_parts ?? [])
    .slice()
    .sort((a, b) => a.order_index - b.order_index)
    .map((p) => ({ id: p.id, title: p.title }))

  // R7-03: alt bölümler ayrı bir liste değil, ait oldukları bölümün
  // altında taşınır. Böylece düzenleme arayüzü ağacı olduğu gibi görür
  // (haritanın aksine — orası yaprak listesi ister).
  const allSectionRows = (book.book_sections ?? [])
    .slice()
    .sort((a, b) => a.order_index - b.order_index)

  const subsectionsByParent = new Map<string, typeof allSectionRows>()
  for (const row of allSectionRows) {
    if (!row.parent_section_id) continue
    const list = subsectionsByParent.get(row.parent_section_id) ?? []
    list.push(row)
    subsectionsByParent.set(row.parent_section_id, list)
  }

  const sections = allSectionRows
    .filter((s) => !s.parent_section_id)
    .map((s) => ({
      id: s.id,
      title: s.title,
      testCount: (s.book_tests ?? []).length,
      // Kullanılmış test = ödevde verilmiş VEYA tamamlanmış. İkisi de
      // sayılır: tamamlanmış bir testi silmek öğrencinin yaptığı işi,
      // ödevdekini silmek verilmiş bir görevi yok ederdi.
      usedTestCount: (s.book_tests ?? []).filter(
        (t) =>
          ((t as { homework_items?: unknown[] }).homework_items ?? []).length > 0 ||
          ((t as { test_completions?: unknown[] }).test_completions ?? []).length > 0
      ).length,
      subsections: (subsectionsByParent.get(s.id) ?? []).map((sub) => ({
        id: sub.id,
        title: sub.title,
        testStart: sub.test_start ?? null,
        testEnd: sub.test_end ?? null,
        testCount: (sub.book_tests ?? []).length,
        pageStart: sub.page_start ?? null,
        pageEnd: sub.page_end ?? null,
        // M1.0-06: Alt Bölüm'de de müfredat eşlemesi yapılabilsin diye
        // (üst Bölüm eşlemesi, testler alt bölümdeyse hiç işe yaramıyordu
        // — book_tests.section_id her zaman yaprağı gösterir, 047).
        // Veri zaten üstteki book_sections sorgusunda embed geliyor,
        // yalnız buraya kadar taşınmıyordu.
        topicIds: (sub.book_section_topics ?? []).map((t) => t.topic_id),
      })),
      // R6-17 etiketleri artık düzenlenmiyor; yalnız eski kayıtlarda
      // Parça'ya taşınabilsin diye okunur ipucu olarak gösteriliyor.
      groupLabel: s.group_label ?? null,
      themeLabel: s.theme_label ?? null,
      partId: s.part_id ?? null,
      pageStart: s.page_start ?? null,
      pageEnd: s.page_end ?? null,
      // R7-03 Revize: sayfa kitabında bilgi amaçlı test aralığı.
      testStart: s.test_start ?? null,
      testEnd: s.test_end ?? null,
      topicIds: (s.book_section_topics ?? []).map((t) => t.topic_id),
    }))

  // RESMÎ MÜFREDAT (187): katalog + bu kitabın bölüm bağları. Tablolar
  // yoksa (186/187 uygulanmamış) panel çizilmez.
  const anyDb = supabase as unknown as SupabaseClient
  const [catalog, mappingRes, rangeRes] = await Promise.all([
    loadCurriculumCatalog(anyDb),
    anyDb.from('book_section_curriculum').select('section_id, theme_id, outcome_id').eq('book_id', bookId),
    // Sayfa aralığı bağları (190); tablo yoksa boş.
    anyDb.from('book_page_curriculum').select('theme_id, outcome_id, page_start, page_end').eq('book_id', bookId).order('page_start'),
  ])
  const savedRanges = rangeRes.error
    ? []
    : ((rangeRes.data ?? []) as { theme_id: string; outcome_id: string | null; page_start: number; page_end: number }[]).map((r) => ({
        themeId: r.theme_id,
        outcomeId: r.outcome_id,
        start: r.page_start,
        end: r.page_end,
      }))
  const mappings = new Map<string, CurriculumNode>(
    ((mappingRes.data ?? []) as { section_id: string; theme_id: string; outcome_id: string | null }[]).map((m) => [
      m.section_id,
      { themeId: m.theme_id, outcomeId: m.outcome_id },
    ])
  )
  const curriculumReady = catalog.available && !mappingRes.error
  const coverage = computeBookCoverage({
    sections: allSectionRows.map((r) => ({ id: r.id, parentId: r.parent_section_id ?? null })),
    units: allSectionRows.flatMap((r) =>
      (r.book_tests ?? []).map((t) => ({ id: t.id, sectionId: r.id, pageStart: (t as { page_start: number | null }).page_start ?? null }))
    ),
    mappings,
    ranges: savedRanges.map((r) => ({ start: r.start, end: r.end, node: { themeId: r.themeId, outcomeId: r.outcomeId } })),
  })
  const allPages = allSectionRows.flatMap((r) => (r.book_tests ?? []).map((t) => (t as { page_start: number | null }).page_start)).filter((p): p is number => p !== null)
  const pageBounds = allPages.length ? { first: Math.min(...allPages), last: Math.max(...allPages) } : null
  const pagesOf = (r: (typeof allSectionRows)[number]) => {
    const pages = (r.book_tests ?? []).map((t) => (t as { page_start: number | null }).page_start).filter((p): p is number => p !== null)
    if (pages.length) return formatRanges(rangesFromPages(pages))
    return r.page_start && r.page_end ? `${r.page_start}-${r.page_end}` : ''
  }
  const panelSections: PanelSection[] = allSectionRows
    .filter((r) => !r.parent_section_id)
    .flatMap((r) => [
      { id: r.id, title: r.title, depth: 0 as const, pages: pagesOf(r), node: mappings.get(r.id) ?? null, inherited: false },
      ...(subsectionsByParent.get(r.id) ?? []).map((c) => ({
        id: c.id,
        title: c.title,
        depth: 1 as const,
        pages: pagesOf(c),
        node: mappings.get(c.id) ?? mappings.get(r.id) ?? null,
        inherited: !mappings.has(c.id) && mappings.has(r.id),
      })),
    ])
  const matchedCourse = catalog.courses.find((c) => c.subject === book.subject && c.levelExam === book.level_exam)

  const topicSections = allSectionRows
    .filter((r) => !r.parent_section_id)
    .map((r) => ({ id: r.id, title: r.title, pages: pagesOf(r), topicIds: (r.book_section_topics ?? []).map((t) => t.topic_id) }))
  const withTopics = topicSections.filter((s) => s.topicIds.length > 0).length
  const official = curriculumReady && coverage.percent !== null ? formatPercent(coverage.percent) : null
  const unit = unitLabel(book.tracking_mode ?? 'test')

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div className="flex items-start gap-2">
        <Button variant="ghost" size="icon-sm" className="mt-0.5" render={<Link href={`/teacher/books/${bookId}`} />} aria-label="Kitaba dön">
          <ArrowLeft className="size-4" />
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-semibold">{book.title}</h1>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <Badge variant="neutral">{book.subject}</Badge>
            {book.level_exam && <Badge variant="neutral">{book.level_exam}</Badge>}
            <Badge variant="neutral">{unit.charAt(0).toLocaleUpperCase('tr') + unit.slice(1)} takibi</Badge>
          </div>
        </div>
      </div>

      <EditSteps
        bookId={bookId}
        active={step}
        status={{
          icindekiler: sections.length ? `${sections.length} bölüm` : 'Henüz bölüm yok',
          esleme: sections.length
            ? [official && `Resmî ${official}`, `Konu ${withTopics}/${topicSections.length}`].filter(Boolean).join(' · ')
            : 'Önce içindekiler',
        }}
      />

      {step !== 'esleme' && (
        <CurriculumThemesProvider themes={curriculumReady ? (matchedCourse?.themes ?? []) : []}>
          <BookEditForm
            bookId={book.id}
            view={step}
            defaultValues={{
              title: book.title,
              subject: book.subject,
              publisher: book.publisher ?? '',
              levelExam: book.level_exam ?? '',
              curriculumProgram: book.curriculum_program ?? 'Belirtilmedi',
              editionYear: book.edition_year ?? undefined,
              resourceType: book.resource_type ?? 'Belirtilmedi',
              structureKind: (book.structure_kind ?? 'single') as 'single' | 'multi',
              description: book.description ?? '',
              videoMode: book.video_mode ?? 'none',
              videoUrl: book.video_url ?? '',
            }}
            sections={sections}
            parts={parts}
            topics={topics}
            topicsFiltered={filtered}
            trackingMode={book.tracking_mode ?? 'test'}
            hasProgress={hasProgress === true}
            usedPagesBySection={usedPagesBySection}
          />
        </CurriculumThemesProvider>
      )}

      {step === 'bilgiler' && (
        <NextStep href={`/teacher/books/${bookId}/edit?adim=icindekiler`} label="İçindekilere geç" />
      )}
      {step === 'icindekiler' && sections.length > 0 && (
        <NextStep href={`/teacher/books/${bookId}/edit?adim=esleme`} label="Eşlemeye geç" />
      )}

      {step === 'esleme' && (
        <>
          {/* NEYİ NEYLE EŞLİYORUM? İki ayrı bağ, iki ayrı amaç. Öğretmen
              ikisini de "müfredat" diye okuyup karıştırıyordu. */}
          <section className="rounded-xl border bg-card p-5">
            <h2 className="text-base font-semibold">Bu kitapta iki bağ kurulur</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              İkisi de isteğe bağlı ve birbirinden bağımsız. Kitabın bölüm adları değişmez; ödev yine kitaptaki adıyla verilir.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <LinkCard
                href="#resmi"
                icon={<GraduationCap className="size-4" aria-hidden />}
                title="1. Resmî müfredat (MEB)"
                body="Sayfa → tema ve öğrenme çıktısı. Okul sınavı sonucu bununla okunur."
                status={curriculumReady ? (official ? `Birimlerin ${official} kadarı bağlı` : 'Henüz bağ yok') : 'Katalog hazır değil'}
                done={curriculumReady && coverage.totalUnits > 0 && coverage.unmappedUnits === 0}
              />
              <LinkCard
                href="#konular"
                icon={<Tags className="size-4" aria-hidden />}
                title="2. Konularınız"
                body="Bölüm → kendi konu listeniz. Akademik Akış ve ödev önerileri bunu kullanır."
                status={`${withTopics}/${topicSections.length} bölüm bağlı`}
                done={topicSections.length > 0 && withTopics === topicSections.length}
              />
            </div>
          </section>

          {curriculumReady && (
            <CurriculumPanel
              bookId={book.id}
              courses={catalog.courses}
              matchedCourseId={matchedCourse?.id ?? null}
              sections={panelSections}
              coverage={coverage}
              pageMode={book.tracking_mode === 'page'}
              savedRanges={savedRanges}
              pageBounds={pageBounds}
            />
          )}

          <section id="konular" className="scroll-mt-20 space-y-4 rounded-xl border bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-xl">
                <h2 className="flex items-center gap-2 text-base font-semibold">
                  <Tags className="size-4 text-primary" aria-hidden />
                  Konularınız
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Her bölümü Müfredat ekranındaki kendi konularınıza bağlayın. Bir bölüm birden fazla konuya bağlanabilir.
                </p>
              </div>
              {/* 2c: bütün bölümler tek tabloda, önerilerle. */}
              <Button variant="outline" size="sm" render={<Link href={`/teacher/books/${bookId}/eslestir`} />}>
                <BookOpenCheck />
                Toplu eşle (önerilerle)
              </Button>
            </div>
            <SectionTopics bookId={book.id} sections={topicSections} topics={topics} topicsFiltered={filtered} />
          </section>
        </>
      )}
    </div>
  )
}

function NextStep({ href, label }: { href: string; label: string }) {
  return (
    <div className="flex justify-end">
      <Button variant="outline" render={<Link href={href} />}>
        {label}
        <ArrowRight />
      </Button>
    </div>
  )
}

function LinkCard({ href, icon, title, body, status, done }: { href: string; icon: React.ReactNode; title: string; body: string; status: string; done: boolean }) {
  return (
    <a href={href} className="group rounded-lg border p-4 transition-colors hover:border-primary/40 hover:bg-muted/40">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <span className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary">{icon}</span>
        {title}
      </p>
      <p className="mt-2 text-sm text-muted-foreground">{body}</p>
      <p className="mt-3">
        <Badge variant={done ? 'success' : 'neutral'}>{status}</Badge>
      </p>
    </a>
  )
}
