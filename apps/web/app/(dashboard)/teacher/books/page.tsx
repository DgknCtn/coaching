import type { Metadata } from 'next'
import Link from 'next/link'
import { Plus, Library, LibraryBig, Download, ChevronLeft, ChevronRight } from 'lucide-react'
import { getTeacherContext } from '@/lib/workspace'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState } from '@/components/shared/empty-state'
import { BookCard } from '@/components/shared/book-card'
import { Section } from '@/components/shared/section'
import { BookPoolFilters } from './book-pool-filters'
import { BookPoolImport } from '@/components/shared/book-pool-import'

export const metadata: Metadata = { title: 'Kitaplar' }

export const dynamic = 'force-dynamic'

// Kitap Havuzu (R4 §2).
//
// 021 ile havuz dönemden ayrıldı: liste artık aktif döneme göre kısıtlanmaz,
// çünkü 100+ kitaplık havuz bir kez emek verilerek kurulan kalıcı bir
// kütüphanedir. Dönem bağı yalnızca öğrenciye atama anında anlamlıdır.
//
// Filtreleme sunucu tarafında yapılır; istemciye yalnızca eşleşen kitaplar
// iner. Filtre durumu URL'dedir (bkz. BookPoolFilters).
interface PageProps {
  searchParams: Promise<{
    q?: string
    subject?: string
    level?: string
    publisher?: string
    year?: string
    tracking?: string
    program?: string
    /** R7-02 §6.2: Kaynak Türü filtresi. */
    type?: string
    /** F8: 1'den başlayan sayfa numarası. */
    page?: string
  }>
}

// F8 (İnceleme raporu, 05.12.2026): havuz 500 kartı tek seferde basıyordu
// (~371 KB HTML, aynı veri RSC yükünde bir kez daha). Sunucu tarafında
// sayfalanır; toplam sayı `count` ile ayrıca gelir.
const BOOKS_PAGE_SIZE = 48

export default async function BooksPage({ searchParams }: PageProps) {
  const { supabase, workspaceId } = await getTeacherContext()
  const { page: pageParam, ...filters } = await searchParams
  const page = Math.max(1, Math.floor(Number(pageParam)) || 1)
  const from = (page - 1) * BOOKS_PAGE_SIZE

  let query = supabase
    .from('books')
    .select(`
      id, title, subject, publisher, exam_type, level_exam, edition_year,
      tracking_mode, curriculum_program, resource_type, structure_kind, status,
      book_tests(count),
      book_sections(count)
    `, { count: 'exact' })
    .eq('workspace_id', workspaceId)
    .neq('status', 'archived')
    .order('created_at', { ascending: false })
    .order('id', { ascending: true })

  if (filters.q) {
    // Kitap adı veya yayın adında geçen kaynaklar.
    const term = filters.q.replace(/[%,()]/g, ' ').trim()
    if (term) query = query.or(`title.ilike.%${term}%,publisher.ilike.%${term}%`)
  }
  if (filters.subject) query = query.eq('subject', filters.subject)
  if (filters.level) query = query.eq('level_exam', filters.level)
  if (filters.publisher) query = query.eq('publisher', filters.publisher)
  if (filters.tracking) query = query.eq('tracking_mode', filters.tracking)
  // R6-14: öğretim programı. level_exam ile BAĞIMSIZ bir filtredir; TYT
  // seçmek 1. Aşama kaynaklarını getirmez çünkü ikisi ayrı değerlerdir.
  if (filters.program) query = query.eq('curriculum_program', filters.program)
  // R7-02 §6.2: tür yalnız bir sınıflamadır; kaynağın kaç tanesinin aynı
  // türde olduğu önemsizdir, filtre bunu kısıtlamaz.
  if (filters.type) query = query.eq('resource_type', filters.type)
  if (filters.year && /^\d{4}$/.test(filters.year)) {
    query = query.eq('edition_year', Number(filters.year))
  }

  const { data: books, count } = await query.range(from, from + BOOKS_PAGE_SIZE - 1)
  const total = count ?? books?.length ?? 0
  const pageCount = Math.max(1, Math.ceil(total / BOOKS_PAGE_SIZE))
  const pageHref = (n: number) => {
    const q = new URLSearchParams(
      Object.entries(filters).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1] !== '')
    )
    if (n > 1) q.set('page', String(n))
    const qs = q.toString()
    return qs ? `/teacher/books?${qs}` : '/teacher/books'
  }

  // Filtre seçenekleri havuzun gerçek içeriğinden türetilir; kullanıcıya
  // hiç kitabı olmayan bir yayın/yıl gösterilmez.
  const { data: facetRows } = await supabase
    .from('books')
    .select('publisher, edition_year')
    .eq('workspace_id', workspaceId)
    .neq('status', 'archived')
    .limit(1000)

  const publishers = Array.from(
    new Set((facetRows ?? []).map((r) => r.publisher).filter((p): p is string => !!p))
  ).sort((a, b) => a.localeCompare(b, 'tr'))

  const editionYears = Array.from(
    new Set((facetRows ?? []).map((r) => r.edition_year).filter((y): y is number => y != null))
  ).sort((a, b) => b - a)

  const hasAnyBook = (facetRows?.length ?? 0) > 0

  // Havuz filtreleri dışa aktarıma aynen taşınır (export/route.ts aynı anahtarları okur).
  const exportQuery = new URLSearchParams(
    Object.entries(filters).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1] !== '')
  ).toString()

  return (
    <div className="max-w-6xl space-y-6 p-6 md:p-8">
      <PageHeader
        title="Kitap Havuzu"
        subtitle="Tüm dönemlerde kullanılabilen kalıcı kaynak kütüphanesi"
        // Dört-beş düğme tablette başlığı sıfıra kadar eziyordu.
        className="sm:flex-col xl:flex-row"
        action={
          <div className="flex flex-wrap gap-2">
            {/* Bu bir DOSYA İNDİRME uçtur (route handler), sayfa değil.
                next/link istemci tarafı gezinme yapar ve indirmeyi bozar;
                kural burada yanlış pozitif veriyor. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <Button size="sm" variant="outline" render={<a href="/teacher/books/export?format=json" />}>
              <Download />
              Yedek al
            </Button>
            {/* EK-05: yalnız filtrelenen kitaplar — tüm katalog zorunlu değil,
                dosya küçük kalır ve başka hesaba kolayca aktarılır. */}
            {exportQuery && (
              <Button size="sm" variant="outline" render={<a href={`/teacher/books/export?format=json&${exportQuery}`} />}>
                <Download />
                Filtrelenenleri dışa aktar ({books?.length ?? 0})
              </Button>
            )}
            {/* İÇE AKTARMA YEDEĞİN HEMEN YANINDA: "yedek al" tek başına
                yarım bir vaatti — dosya iniyordu ama geri konulamıyordu.
                İki düğme yan yana durunca yedeğin ne işe yaradığı da
                anlaşılıyor. */}
            <BookPoolImport />
            {/* 069: yeni koçun havuzu boş açılıyor ve tek çıkış yolu her
                kaynağı elle girmekti. Kütüphane girişi "Yeni Kitap"ın
                YANINDA duruyor — iki yol da aynı anda görünmezse koç
                zaten bildiği zor yolu seçer. */}
            <Button size="sm" variant="outline" render={<Link href="/teacher/books/library" />}>
              <LibraryBig />
              Kütüphaneden Ekle
            </Button>
            <Button size="sm" render={<Link href="/teacher/books/new" />}>
              <Plus />
              Yeni Kitap
            </Button>
          </div>
        }
      />

      {!hasAnyBook ? (
        <Section variant="card">
          {/* Boş havuzda ASIL kazanç kütüphanededir: 60 bölümlük bir
              kaynağı elle kurmak yerine seçip kopyalamak. Bu yüzden burada
              birincil eylem odur; elle ekleme ikinci sırada durur. */}
          <EmptyState
            icon={Library}
            mascot="search"
            title="Kitap havuzu boş"
            description="Hazır kaynakları kütüphaneden seçerek başlayabilir ya da kendi kitabınızı elle ekleyebilirsiniz."
            action={{ label: 'Kütüphaneden ekle', href: '/teacher/books/library' }}
          />
          <div className="pb-8 text-center">
            <Button variant="ghost" size="sm" render={<Link href="/teacher/books/new" />}>
              <Plus />
              Kendi kitabımı elle ekle
            </Button>
          </div>
        </Section>
      ) : (
        <>
          <BookPoolFilters
            publishers={publishers}
            editionYears={editionYears}
            resultCount={total}
          />

          {!books?.length ? (
            <Section variant="card">
              <EmptyState
                icon={Library}
                title="Eşleşen kitap yok"
                description="Arama veya filtreleri değiştirerek tekrar deneyin."
              />
            </Section>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {books.map((book) => {
                const testCount = (book.book_tests as unknown as { count: number }[])?.[0]?.count ?? 0
                const sectionCount = (book.book_sections as unknown as { count: number }[])?.[0]?.count ?? 0
                return (
                  <BookCard
                    key={book.id}
                    book={{
                      id: book.id,
                      title: book.title,
                      subject: book.subject,
                      publisher: book.publisher,
                      exam_type: book.exam_type,
                      level_exam: book.level_exam,
                      edition_year: book.edition_year,
                      sectionCount,
                      testCount,
                      tracking_mode: book.tracking_mode,
                      curriculum_program: book.curriculum_program,
                      resource_type: book.resource_type,
                      structure_kind: book.structure_kind,
                    }}
                    href={`/teacher/books/${book.id}`}
                  />
                )
              })}
            </div>
          )}

          {pageCount > 1 && (
            <nav aria-label="Sayfalar" className="flex items-center justify-between gap-3 text-sm">
              <span className="text-muted-foreground tabular-nums">
                {from + 1}–{Math.min(from + BOOKS_PAGE_SIZE, total)} / {total} kitap
              </span>
              <div className="flex items-center gap-2">
                {page > 1 && (
                  <Button size="sm" variant="outline" render={<Link href={pageHref(page - 1)} />}>
                    <ChevronLeft />
                    Önceki
                  </Button>
                )}
                <span className="text-muted-foreground tabular-nums">
                  Sayfa {page} / {pageCount}
                </span>
                {page < pageCount && (
                  <Button size="sm" variant="outline" render={<Link href={pageHref(page + 1)} />}>
                    Sonraki
                    <ChevronRight />
                  </Button>
                )}
              </div>
            </nav>
          )}
        </>
      )}
    </div>
  )
}
