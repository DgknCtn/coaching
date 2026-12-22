import type { Metadata } from 'next'
import Link from 'next/link'
import { formatUnitCount, unitTitle } from '@/lib/unit-labels'
import { formatTestRange } from '@/lib/book-structure'
import { cn } from '@/lib/utils'
import { notFound } from 'next/navigation'
import { ArrowLeft, BookOpen, Download, Pencil, Users } from 'lucide-react'
import { getTeacherContext } from '@/lib/workspace'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { LibrarySubmitButton } from './library-submit-button'
import { PoolCleanup } from './pool-cleanup'

export const metadata: Metadata = { title: 'Kitap' }

export const dynamic = 'force-dynamic'

export default async function BookDetailPage({
  params,
}: {
  params: Promise<{ bookId: string }>
}) {
  const { bookId } = await params
  const { supabase, workspaceId } = await getTeacherContext()

  const { data: book } = await supabase
    .from('books')
    .select(`
      id, title, subject, publisher, exam_type, level_exam, description, status,
      tracking_mode, library_status, library_review_note,
      book_sections(
        id, title, order_index, status, parent_section_id, test_start, test_end,
        book_tests(id, title, order_index, status)
      )
    `)
    .eq('id', bookId)
    .eq('workspace_id', workspaceId)
    .single()

  if (!book || book.status === 'archived') notFound()

  const { data: assignments } = await supabase
    .from('student_book_assignments')
    .select('id, student_id, status, students(full_name)')
    .eq('book_id', bookId)
    .eq('workspace_id', workspaceId)
    .neq('status', 'archived')

  // HAVUZ TEMİZLİĞİ İÇİN HER DURUM SAYILIR (R7 §7.3): "hiç atanmamış mı?"
  // sorusunun yanıtı yalnız aktif atamalara bakarak verilemez. Bekliyor
  // durumundaki ya da geçmişte kaldırılmış bir ilişki de kaynağın
  // kullanıldığını gösterir; böyle bir kaydı silmek geçmişi bozardı.
  const { count: totalAssignmentCount } = await supabase
    .from('student_book_assignments')
    .select('id', { count: 'exact', head: true })
    .eq('book_id', bookId)
    .eq('workspace_id', workspaceId)

  const sections = (book.book_sections ?? []).sort((a, b) => a.order_index - b.order_index)
  const totalTests = sections.reduce((sum, s) => {
    const activeTests = (s.book_tests ?? []).filter((t) => t.status === 'active')
    return sum + activeTests.length
  }, 0)

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Link href="/teacher/books">
          <Button variant="ghost" size="icon-sm">
            <ArrowLeft className="size-4" />
          </Button>
        </Link>
        <div className="min-w-48 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold">{book.title}</h1>
            {/* R6-16: level_exam gerçek seviye/sınav değeridir. exam_type,
                 021'deki derive_exam_type ile dar bir kümeye indirgenir ve
                 '9. Sınıf' gibi değerleri 'Other' yapar. Görüntülemede
                 canonical alan level_exam'dır. */}
            {(book.level_exam || book.exam_type) && (
              <Badge variant="secondary">{book.level_exam || book.exam_type}</Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{book.subject}{book.publisher ? ` · ${book.publisher}` : ''}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* 069: iyi kurulmuş bir kaynağı ortak kütüphaneye taşımanın yolu. */}
          <LibrarySubmitButton
            bookId={bookId}
            libraryStatus={book.library_status}
            reviewNote={book.library_review_note}
          />
          {/* EK-05: tek kitabı dosyaya al — tüm havuzu taşımadan başka hesaba aktarmak için. */}
          <Button variant="outline" size="sm" render={<a href={`/teacher/books/export?format=json&ids=${bookId}`} />}>
            <Download className="size-4" />
            Dışa aktar
          </Button>
          <Button
            variant="outline"
            size="sm"
            render={<Link href={`/teacher/books/${bookId}/edit`} />}
          >
            <Pencil className="size-4" />
            Düzenle
          </Button>
        </div>
      </div>

      {book.description && (
        <p className="text-sm text-muted-foreground mb-6">{book.description}</p>
      )}

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <Card>
          <CardContent className="pt-4 text-center">
            <p className="text-2xl font-semibold tabular-nums tracking-tight">{sections.length}</p>
            <p className="text-xs text-muted-foreground">Bölüm</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 text-center">
            <p className="text-2xl font-semibold tabular-nums tracking-tight">{totalTests}</p>
            <p className="text-xs text-muted-foreground">{unitTitle(book.tracking_mode)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 text-center">
            <p className="text-2xl font-semibold tabular-nums tracking-tight">{assignments?.length ?? 0}</p>
            <p className="text-xs text-muted-foreground">Öğrenci</p>
          </CardContent>
        </Card>
      </div>

      {/* Sections */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <BookOpen className="size-4" /> Bölümler
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {sections.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4">Bölüm yok.</p>
          ) : (
            <div className="divide-y">
              {sections.map((section) => {
                const activeTests = (section.book_tests ?? []).filter(t => t.status === 'active')
                // R7-03: alt bölümler ait oldukları bölümün altında girintili
                // görünür; kendi test aralıklarını da taşırlar.
                const isSubsection = !!section.parent_section_id
                const range = formatTestRange(section.test_start, section.test_end)
                return (
                  <div
                    key={section.id}
                    className={cn(
                      'flex items-center justify-between gap-3 py-2.5 text-sm',
                      isSubsection && 'pl-4'
                    )}
                  >
                    <span className="min-w-0">
                      <span className="truncate">{section.title}</span>
                      {range && (
                        <span className="ml-2 text-[11px] text-muted-foreground">{range}</span>
                      )}
                    </span>
                    <span className="shrink-0 text-muted-foreground text-xs">
                      {activeTests.length === 0 && isSubsection === false
                        ? '—'
                        : formatUnitCount(activeTests.length, book.tracking_mode)}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Assigned students */}
      {(assignments?.length ?? 0) > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="size-4" /> Atanmış Öğrenciler
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="divide-y">
              {assignments!.map((a) => {
                const student = a.students as unknown as { full_name: string }
                return (
                  <div key={a.id} className="py-2.5">
                    <Link href={`/teacher/students/${a.student_id}`} className="text-sm hover:underline">
                      {student.full_name}
                    </Link>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      <PoolCleanup
        bookId={book.id}
        bookTitle={book.title}
        assignmentCount={totalAssignmentCount ?? 0}
      />
    </div>
  )
}
