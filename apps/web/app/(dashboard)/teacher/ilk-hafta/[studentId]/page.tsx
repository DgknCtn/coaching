import Link from 'next/link'
import { notFound } from 'next/navigation'
import { possessive } from '@iz/shared/format'
import { buttonVariants } from '@/components/ui/button'
import { Mascot } from '@/components/shared/mascot'
import { loadOpenWork } from '@/lib/open-homework'
import { createClient } from '@/lib/supabase/server'
import { getTeacherContext } from '@/lib/workspace'
import { StudentLoginSection } from '../../students/[studentId]/student-login-section'

export const metadata = { title: 'İlk hafta hazır' }

const due = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' })

// İLK HAFTA HAZIR (web-ux-plan §6): ilk ödevden sonra tek iş kalır, girişi
// göndermek. Ödev sayısı ve teslim günü kayıttan okunur.
export default async function FirstWeekPage({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = await params
  const { workspaceId } = await getTeacherContext()
  const supabase = await createClient()
  const { data: student } = await supabase.from('students').select('full_name, status').eq('id', studentId).eq('workspace_id', workspaceId).maybeSingle()
  if (!student || student.status === 'archived') notFound()
  const work = await loadOpenWork(supabase, { workspaceId, studentId })
  const books = new Map<string, number>()
  for (const i of work.items) books.set(i.bookTitle ?? 'Kitap', (books.get(i.bookTitle ?? 'Kitap') ?? 0) + 1)
  const first = student.full_name.split(' ')[0]

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6 md:p-8">
      <section className="flex flex-col items-center rounded-[28px] bg-canvas-warm px-6 pt-8 text-center">
        <h1 className="text-3xl font-bold tracking-tight text-balance">
          {work.items.length > 0 ? `${possessive(first)} ilk haftası hazır` : `${first} henüz ödev almadı`}
        </h1>
        {work.activeFlow && work.items.length > 0 && <p className="mt-2 text-lg">Son teslim {due.format(new Date(work.activeFlow.dueAt))}</p>}
        <ul className="mt-3 text-muted-foreground">
          {[...books].map(([title, n]) => (
            <li key={title}>
              {title} · {n} çalışma
            </li>
          ))}
        </ul>
        <Mascot pose={work.items.length > 0 ? 'cheer' : 'hold'} height={180} className="mt-4" />
      </section>

      <StudentLoginSection studentId={studentId} studentName={student.full_name} />

      <Link href="/teacher" className={buttonVariants({ variant: 'ghost', className: 'h-11 w-full' })}>
        Bugün ekranına dön
      </Link>
    </div>
  )
}
