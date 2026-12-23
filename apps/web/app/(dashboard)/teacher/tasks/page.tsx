import type { Metadata } from 'next'
import Link from 'next/link'
import { CheckCircle2, Clock, MessageSquareDashed } from 'lucide-react'
import {
  loadOverdueItems,
  loadPendingApprovals,
  loadPendingCheckIns,
  type PendingCheckIn,
} from '@iz/shared/loaders/teacher-approvals'
import { getTeacherContext } from '@/lib/workspace'
import { formatRelativeTime } from '@/lib/student-attention'
import { COUNTER_LABEL } from '@/lib/homework-status'
import { PageHeader } from '@/components/shared/page-header'
import { Section } from '@/components/shared/section'
import { EmptyState } from '@/components/shared/empty-state'
import { DataTable, type Column } from '@/components/shared/data-table'
import { SubmissionList } from '../submission-list'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Onaylar ve görevler' }

export const dynamic = 'force-dynamic'

const FILTERS = ['approval', 'overdue', 'checkin'] as const
type Filter = (typeof FILTERS)[number]

const TABS: { key: Filter; label: string }[] = [
  { key: 'approval', label: COUNTER_LABEL.pendingApproval },
  { key: 'overdue', label: COUNTER_LABEL.overdue },
  { key: 'checkin', label: 'Haber alınamayan' },
]

const EMPTY = {
  approval: {
    icon: CheckCircle2,
    title: 'Onay kuyruğu boş',
    description: 'Öğretmen onayı bekleyen çalışma yok.',
  },
  overdue: {
    icon: Clock,
    title: 'Geciken çalışma yok',
    description: 'Teslim tarihi geçmiş tamamlanmamış görev bulunmuyor.',
  },
}

const CHECK_IN_COLUMNS: Column<PendingCheckIn>[] = [
  {
    key: 'student',
    header: 'Öğrenci',
    render: (r) => <span className="font-medium">{r.student_full_name}</span>,
  },
  {
    key: 'due',
    header: 'Beklenen bildirim',
    hideBelow: 'sm',
    render: (r) => (
      <span className="text-sm text-muted-foreground">{formatRelativeTime(r.pending_check_in_since)}</span>
    ),
  },
  {
    key: 'last',
    header: 'Son temas',
    align: 'right',
    render: (r) => <span className="text-sm text-destructive">{formatRelativeTime(r.last_check_in_at)}</span>,
  },
]

export default async function TeacherTasksPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; student?: string }>
}) {
  const { filter: rawFilter, student: rawStudent } = await searchParams
  const filter: Filter = FILTERS.includes(rawFilter as Filter)
    ? (rawFilter as Filter)
    : 'approval'

  // R6-10: öğrenci detayındaki sayaçlar bu ekranı O ÖĞRENCİYE daraltarak
  // açar. Global sayaçlarla öğrenci bağlamı bilinçli olarak ayrıdır;
  // parametre URL'de olduğu için tarayıcı geri tuşu ve yenileme doğru çalışır.
  const studentFilter =
    rawStudent && /^[0-9a-f-]{36}$/i.test(rawStudent) ? rawStudent : null

  const { supabase, workspaceId } = await getTeacherContext()

  // Sorgular ve gruplama mobille ortak (@iz/shared/loaders/teacher-approvals).
  const checkIns = filter === 'checkin' ? await loadPendingCheckIns(supabase, workspaceId) : []
  const groups =
    filter === 'approval'
      ? await loadPendingApprovals(supabase, workspaceId, studentFilter)
      : filter === 'overdue'
        ? await loadOverdueItems(supabase, workspaceId, studentFilter)
        : []

  const work = groups.reduce((n, g) => n + g.count, 0)
  const students = new Set(groups.map((g) => g.studentId)).size

  return (
    <div className="max-w-5xl space-y-8 p-6 md:p-8">
      <PageHeader
        title="Onaylar ve görevler"
        subtitle={
          studentFilter
            ? `Tek öğrenciye daraltıldı: ${groups[0]?.studentName ?? 'seçili öğrenci'}.`
            : 'Bugün aksiyon almanızı bekleyen işler.'
        }
      />

      {/* R6-10: öğrenci bağlamı görünür ve geri dönülebilir olmalı. */}
      {studentFilter && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-3 py-2 text-xs">
          <span className="text-muted-foreground">Yalnız bu öğrencinin çalışmaları gösteriliyor.</span>
          <Link href={`/teacher/tasks?filter=${filter}`} className="font-medium hover:underline">
            Tüm öğrencileri göster
          </Link>
          <Link
            href={`/teacher/students/${studentFilter}`}
            className="font-medium hover:underline"
          >
            Öğrenci detayı
          </Link>
        </div>
      )}

      <nav className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/teacher/tasks?filter=${t.key}${
              studentFilter ? `&student=${studentFilter}` : ''
            }`}
            className={cn(
              'rounded-md border px-3 py-1.5 text-sm transition-colors',
              t.key === filter
                ? 'border-transparent bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-accent'
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <Section
        title={TABS.find((t) => t.key === filter)!.label}
        description={
          checkIns.length > 0
            ? `${checkIns.length} öğrenci`
            : work > 0
              ? `${students} ${filter === 'approval' ? 'öğrenciden' : 'öğrencide'} ${work} çalışma`
              : undefined
        }
        variant="card"
      >
        {filter === 'checkin' ? (
          <DataTable
            columns={CHECK_IN_COLUMNS}
            rows={checkIns}
            rowKey={(r) => r.student_id}
            rowHref={(r) => `/teacher/students/${r.student_id}`}
            rowLabel={(r) => `${r.student_full_name} detayına git`}
            empty={{
              icon: MessageSquareDashed,
              title: 'Bekleyen durum bildirimi yok',
              description: '24 saati geçmiş cevapsız bildirim bulunmuyor.',
            }}
          />
        ) : groups.length === 0 ? (
          <EmptyState {...EMPTY[filter]} />
        ) : (
          <SubmissionList groups={groups} mode={filter} now={new Date().getTime()} />
        )}
      </Section>
    </div>
  )
}
