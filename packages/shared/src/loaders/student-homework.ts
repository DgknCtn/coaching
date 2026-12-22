import type { SupabaseClient } from '@supabase/supabase-js'
import { deriveBatchState, splitByFlowOwnership, type HomeworkBatchState } from '../homework-status'

// ÖĞRENCİNİN ÖDEV LİSTESİ — web (/student) ve mobil (Ödevler) için aynı
// sorgu ve aynı bölümleme (docs/mobile-plan.md §3.2). Okuma RLS altında.

export const STUDENT_BATCHES_SELECT = `
  id, title, description, due_date, status, weekly_flow_id,
  homework_items(
    id, status, completed_at, teacher_note, rejected_at, submitted_at, book_id,
    books(title, subject, tracking_mode),
    book_sections(id, title, order_index),
    book_tests(id, title, order_index, page_start)
  )
`

export type StudentHomeworkItem = {
  id: string
  status: string
  completed_at: string | null
  teacher_note: string | null
  rejected_at: string | null
  submitted_at: string | null
  book_id: string | null
  books: { title: string; subject: string | null; tracking_mode: string | null } | null
  book_sections: { id: string; title: string; order_index: number } | null
  book_tests: { id: string; title: string; order_index: number; page_start: number | null } | null
}

export type StudentBatch = {
  id: string
  title: string
  description: string | null
  due_date: string | null
  status: string
  weekly_flow_id: string | null
  homework_items: StudentHomeworkItem[] | null
}

export async function loadStudentBatches(
  db: SupabaseClient,
  ctx: { workspaceId: string; studentId: string }
): Promise<{ batches: StudentBatch[]; activeFlowId: string | null }> {
  const [batchesRes, flowRes] = await Promise.all([
    db
      .from('homework_batches')
      .select(STUDENT_BATCHES_SELECT)
      .eq('student_id', ctx.studentId)
      .eq('workspace_id', ctx.workspaceId)
      .eq('status', 'active')
      .order('due_date', { ascending: true }),
    // AKTİF HAFTALIK AKIŞ (R7-06.02): "hangi iş bu haftanın işi".
    db
      .from('weekly_flows')
      .select('id, due_at')
      .eq('student_id', ctx.studentId)
      .eq('workspace_id', ctx.workspaceId)
      .eq('status', 'active')
      .maybeSingle(),
  ])
  if (batchesRes.error) throw batchesRes.error
  if (flowRes.error) throw flowRes.error
  return {
    batches: (batchesRes.data ?? []) as unknown as StudentBatch[],
    activeFlowId: (flowRes.data as { id: string } | null)?.id ?? null,
  }
}

// Sıra ACİLİYETE göre: önce geciken, sonra öğretmenin geri gönderdiği,
// sonra yapılacaklar. Onay bekleyen ve tamamlanan altta — "gönderdim mi?"
// sorusunun cevabı orada.
export const STUDENT_BATCH_ORDER: HomeworkBatchState[] = [
  'overdue',
  'returned',
  'assigned',
  'pending_approval',
  'completed',
]

export type BatchSections<T> = {
  buckets: Map<HomeworkBatchState, T[]>
  sections: Array<{ state: HomeworkBatchState; items: T[] }>
}

export function sectionsOf<T extends { due_date: string | null; homework_items?: unknown }>(list: readonly T[]): BatchSections<T> {
  const buckets = new Map<HomeworkBatchState, T[]>()
  for (const batch of list) {
    const state = deriveBatchState({
      dueDate: batch.due_date,
      items: ((batch.homework_items ?? []) as { status: string; rejected_at: string | null }[]),
    })
    const bucket = buckets.get(state)
    if (bucket) bucket.push(batch)
    else buckets.set(state, [batch])
  }
  return {
    buckets,
    sections: STUDENT_BATCH_ORDER.map(state => ({ state, items: buckets.get(state) ?? [] })).filter(
      s => s.items.length > 0
    ),
  }
}

const openOf = <T>(buckets: Map<HomeworkBatchState, T[]>) =>
  (buckets.get('overdue')?.length ?? 0) + (buckets.get('returned')?.length ?? 0) + (buckets.get('assigned')?.length ?? 0)

/**
 * GÜNCEL HAFTA EN ÜSTTE (R7-06.02): aktif akışa bağlı ödevler ana çalışma
 * alanı, geçmiş borç ikinci planda. "Bu hafta geciken" ile "geçmiş borç"
 * AYRI sayılır (R7-06.11).
 */
export function organizeStudentHomework<T extends { due_date: string | null; homework_items?: unknown; weekly_flow_id?: string | null; status?: string | null }>(
  batches: readonly T[],
  activeFlowId: string | null
) {
  const split = splitByFlowOwnership(batches, activeFlowId)
  const current = sectionsOf(split.currentWeek)
  const past = sectionsOf(split.pastDebt)
  const overdueThisWeek = current.buckets.get('overdue')?.length ?? 0
  const pastOverdueCount = past.buckets.get('overdue')?.length ?? 0
  const pastOpenCount = openOf(past.buckets)
  const openCount = openOf(current.buckets) + pastOpenCount
  // KAPSAM YAZILI (R7-06.11): hangi gecikmenin hangisi olduğu söylenir.
  const parts =
    overdueThisWeek + pastOverdueCount > 0
      ? [
          overdueThisWeek > 0 ? `Bu hafta ${overdueThisWeek} gecikmiş` : null,
          pastOverdueCount > 0 ? `geçmişten ${pastOverdueCount} gecikmiş` : null,
          `${openCount} açık ödev`,
        ]
          .filter(Boolean)
          .join(' · ')
      : openCount > 0
        ? `${openCount} açık ödev`
        : undefined
  const subtitle = parts && parts.charAt(0).toLocaleUpperCase('tr-TR') + parts.slice(1)
  return { split, current, past, overdueThisWeek, pastOverdueCount, pastOpenCount, openCount, subtitle }
}

/**
 * Haftam'ın altında duran işler (web-ux-plan O1): açık haftaya bağlı olmayan,
 * bitmemiş her ödev. Hafta açılmamışsa hepsi.
 */
export const homeworkOutsideWeek = <T extends { due_date: string | null; homework_items?: unknown; weekly_flow_id?: string | null; status?: string | null }>(
  batches: readonly T[],
  activeFlowId: string | null
): T[] =>
  organizeStudentHomework(batches, activeFlowId)
    .past.sections.filter(s => s.state !== 'completed')
    .flatMap(s => s.items)
