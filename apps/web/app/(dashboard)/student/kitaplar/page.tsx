import type { Metadata } from 'next'
import Link from 'next/link'
import { BookOpen } from 'lucide-react'
import { EmptyState } from '@/components/shared/empty-state'
import { PageHeader } from '@/components/shared/page-header'
import { ProgressBar } from '@/components/shared/progress-bar'
import { TopicTabs } from '@/components/shared/topic-tabs'
import { formatPercent } from '@/lib/format'
import { unitLabel } from '@/lib/unit-labels'
import { getStudentContext } from '@/lib/workspace'

export const metadata: Metadata = { title: 'Kitaplar ve konular' }

export const dynamic = 'force-dynamic'

export default async function StudentBooksPage() {
  const { supabase, student, workspaceId } = await getStudentContext()
  const { data, error } = await supabase
    .from('student_book_progress_view')
    .select('*')
    .eq('student_id', student.id)
    .eq('workspace_id', workspaceId)
  // Okunamayan liste "kitabın yok" diye gösterilmez.
  if (error) throw error

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-8">
      <PageHeader title="Kitaplar ve konular" />
      <TopicTabs active="kitaplar" />
      {data.length === 0 ? (
        <div className="rounded-[20px] border bg-card">
          <EmptyState icon={BookOpen} mascot="hold" title="Henüz kitabın yok" description="Öğretmenin sana kitap verince burada görünecek." />
        </div>
      ) : (
        <ul className="divide-y overflow-hidden rounded-[20px] border bg-card">
          {data.map(p => (
            <li key={p.student_book_assignment_id}>
              <Link href={`/student/books/${p.book_id}`} className="block space-y-2 px-5 py-4 hover:bg-muted/50">
                <div className="flex items-baseline justify-between gap-4">
                  <p className="min-w-0 font-medium">{p.book_title}</p>
                  <p className="shrink-0 text-sm tabular-nums text-muted-foreground">{formatPercent(p.completion_percentage)}</p>
                </div>
                <ProgressBar value={Number(p.completion_percentage)} label={`${p.book_title} ilerlemesi`} />
                <p className="text-sm text-muted-foreground">
                  {p.remaining_tests === 0 ? 'Bitti' : `${p.completed_tests}/${p.total_tests} ${unitLabel(p.tracking_mode)} bitti`}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
