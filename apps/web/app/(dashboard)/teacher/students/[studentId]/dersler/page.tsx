import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { GraduationCap } from 'lucide-react'
import { getTeacherContext } from '@/lib/workspace'
import { courseLayout, courseSummaryLine } from '@/lib/academic-tasks'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState } from '@/components/shared/empty-state'
import { BulkPasteDialog } from '@/components/academic/bulk-paste-dialog'
import { loadCoursesData } from './load'
import { AddCoursesDialog, CourseActiveToggle } from './courses-client'
import { CourseBoard } from './course-board'

export const metadata: Metadata = { title: 'Dersler' }

// DERSLER (M1.0-03 §2) — ders kaynakların başlığı değil, ana akademik
// alan. 0 kaynak boş ders demek değildir: kaynağı olmayan "11. Sınıf
// Coğrafya" da görev, süre hedefi ve haftalık takip taşıyabilir.

export const dynamic = 'force-dynamic'

export default async function CoursesPage({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = await params
  const { supabase, workspaceId } = await getTeacherContext()

  const { data: student } = await supabase
    .from('students')
    .select('id, status')
    .eq('id', studentId)
    .eq('workspace_id', workspaceId)
    .single()
  if (!student || student.status === 'archived') notFound()

  const data = await loadCoursesData(supabase, { workspaceId, studentId })
  const active = data.courses.filter((c) => c.active)
  const passive = data.courses.filter((c) => !c.active)
  const layout = courseLayout(active)
  const base = `/teacher/students/${studentId}/dersler`
  const card = (c: (typeof active)[number]) => ({
    scopeId: c.scopeId,
    name: c.name,
    summary: courseSummaryLine(
      data.resourceCount.get(c.scopeId) ?? { total: 0, active: 0 },
      data.tasks.filter((t) => t.scopeId === c.scopeId && t.status !== 'closed')
    ),
  })

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6 md:p-8">
      <PageHeader
        title="Dersler"
        subtitle="Öğrencinin tüm aktif dersleri — kaynağı olmasa bile görev ve süre hedefi taşır."
        action={
          <div className="flex flex-wrap gap-2">
            <BulkPasteDialog
              studentId={studentId}
              courses={active.map((c) => ({ id: c.scopeId, name: c.name }))}
            />
            <AddCoursesDialog
              studentId={studentId}
              scopes={data.workspaceScopes.map((s) => ({ id: s.id, name: s.name }))}
              existing={data.courses.filter((c) => c.active).map((c) => c.scopeId)}
            />
          </div>
        }
      />

      {active.length === 0 ? (
        <div className="rounded-lg border bg-card">
          <EmptyState
            icon={GraduationCap}
            title="Henüz ders yok"
            description="Öğrencinin okul ve sınav derslerini toplu seçerek ekleyin."
          />
        </div>
      ) : (
        <CourseBoard
          // Ders eklenince/çıkınca ya da özet değişince pano yeniden kurulur
          // (yerel düzen durumu yalnız ilk açılışta başlatılıyor).
          key={JSON.stringify([layout.left.map(card), layout.right.map(card)])}
          studentId={studentId}
          base={base}
          initial={{
            left: layout.left.map(card),
            right: layout.right.map(card),
          }}
        />
      )}

      {data.unassignedBooks.length > 0 && (
        // S3 ek: alanı atanmamış kitap Dersler'de hiç görünmüyordu.
        <section className="rounded-lg border border-dashed bg-card px-4 py-3 text-sm">
          <p className="text-muted-foreground">Alanı atanmamış {data.unassignedBooks.length} kaynak</p>
          <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {data.unassignedBooks.map((b) => (
              <li key={b.bookId}>
                <Link href={`/teacher/students/${studentId}/books/${b.bookId}`} className="font-medium text-primary hover:underline">
                  {b.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {passive.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-medium text-muted-foreground">Pasif dersler</h2>
          <ul className="divide-y rounded-lg border bg-card text-sm">
            {passive.map((c) => (
              <li key={c.scopeId} className="flex items-center justify-between gap-3 px-4 py-2">
                <span className="text-muted-foreground">{c.name}</span>
                <CourseActiveToggle studentId={studentId} scopeId={c.scopeId} active={false} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
