import type { SupabaseClient } from '@supabase/supabase-js'
import { compareHomeworkItems, todayDateString } from '../homework-status'
import { fetchAllRows } from '../fetch-all'
import { describeUnits } from '../work-range'

// ÖĞRETMEN ONAY KUYRUĞU — web (/teacher/tasks) ve mobil (Onaylar) aynı sorgu
// ve aynı gruplama. Yalnız aktif öğrencinin aktif ödevleri (askıya alınan
// öğrenci kuyruğu kirletmez).

export const APPROVAL_ITEM_SELECT = `
  id, submitted_at, studied_on, homework_batch_id, book_id,
  homework_batches!inner(due_date, title, student_id, status, students!inner(full_name, status)),
  books(title, tracking_mode),
  book_sections(title, order_index),
  book_tests(title, order_index)
`

type Nested<T> = T | T[] | null
function one<T>(value: Nested<T>): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value
}

export type ApprovalItemRow = {
  id: string
  submitted_at: string | null
  studied_on: string | null
  homework_batch_id: string
  book_id: string | null
  homework_batches: Nested<{ due_date: string; title: string | null; student_id: string; students: Nested<{ full_name: string | null }> }>
  books: Nested<{ title: string | null; tracking_mode: string | null }>
  book_sections: Nested<{ title: string | null; order_index?: number | null }>
  book_tests: Nested<{ title: string | null; order_index?: number | null }>
}

export type ApprovalGroup = {
  key: string
  batchTitle: string | null
  dueDate: string | null
  studentId: string
  studentName: string
  bookTitle: string
  trackingMode: string
  /** "Sinir Sistemi, sayfa 4–27" */
  what: string
  /** En eski teslim: ne kadardır beklediği buradan okunur. */
  submittedAt: string | null
  count: number
  items: {
    id: string
    sectionTitle: string | null
    sectionOrderIndex: number | null
    unitTitle: string | null
    unitOrderIndex: number | null
    submittedAt: string | null
    studiedOn: string | null
  }[]
}

/**
 * Tek satırda ne toplanır?
 *   student  Onay kuyruğu: öğrenci + kitap. Sayfaların hangi ödevden geldiği
 *            onay kararını değiştirmez (web-ux-plan C4).
 *   batch    Geciken iş: ödev + kitap. Her ödevin teslim günü ayrıdır.
 *
 * Satırlar geldiği sırada kalır; yalnız bir öğrencinin satırları bölünmez.
 */
export function groupApprovals(rows: ApprovalItemRow[], by: 'student' | 'batch'): ApprovalGroup[] {
  const map = new Map<string, ApprovalGroup>()
  for (const row of rows) {
    const batch = one(row.homework_batches)
    const studentId = batch?.student_id ?? '—'
    const key = `${by === 'student' ? studentId : row.homework_batch_id}:${row.book_id ?? '-'}`
    const group = map.get(key) ?? {
      key,
      batchTitle: batch?.title ?? null,
      dueDate: batch?.due_date ?? null,
      studentId,
      studentName: one(batch?.students ?? null)?.full_name ?? '—',
      bookTitle: one(row.books)?.title ?? 'Kitap',
      trackingMode: one(row.books)?.tracking_mode ?? 'test',
      what: '',
      submittedAt: null,
      count: 0,
      items: [],
    }
    group.count++
    if (row.submitted_at && (!group.submittedAt || row.submitted_at < group.submittedAt)) group.submittedAt = row.submitted_at
    group.items.push({
      id: row.id,
      sectionTitle: one(row.book_sections)?.title ?? null,
      sectionOrderIndex: one(row.book_sections)?.order_index ?? null,
      unitTitle: one(row.book_tests)?.title ?? null,
      unitOrderIndex: one(row.book_tests)?.order_index ?? null,
      submittedAt: row.submitted_at,
      studiedOn: row.studied_on,
    })
    map.set(key, group)
  }
  for (const group of map.values()) {
    group.items.sort(compareHomeworkItems)
    group.what = describeUnits(group.items.map(i => ({ sectionTitle: i.sectionTitle, orderIndex: i.unitOrderIndex })), group.trackingMode)
  }
  const groups = [...map.values()]
  return [...new Set(groups.map(g => g.studentId))].flatMap(id => groups.filter(g => g.studentId === id))
}

// ÇALIŞMA ALANI GENELİ LİSTELER 1000 SATIRI AŞABİLİR (İz Revize 3.0.3):
// PostgREST sessizce keser; onay ve gecikme sayıları eksik çıkardı. Sayfa
// sayfa, deterministik sırayla okunur (fetch-all.ts).

/** Onay bekleyen teslimler, en eski teslim önce. */
export async function loadPendingApprovals(db: SupabaseClient, workspaceId: string, studentId?: string | null) {
  const { data, error } = await fetchAllRows((from, to) => {
    let query = db
      .from('homework_items')
      .select(APPROVAL_ITEM_SELECT)
      .eq('workspace_id', workspaceId)
      .eq('status', 'pending_approval')
      .eq('homework_batches.status', 'active')
      .eq('homework_batches.students.status', 'active')
    if (studentId) query = query.eq('homework_batches.student_id', studentId)
    return query.order('submitted_at', { ascending: true }).order('id').range(from, to)
  })
  if (error) throw error
  return groupApprovals((data ?? []) as unknown as ApprovalItemRow[], 'student')
}

/** Teslim tarihi geçmiş, hâlâ öğrenciden beklenen kalemler (eski önce). */
export async function loadOverdueItems(db: SupabaseClient, workspaceId: string, studentId?: string | null) {
  const today = todayDateString()
  const { data, error } = await fetchAllRows((from, to) => {
    let query = db
      .from('homework_items')
      .select(APPROVAL_ITEM_SELECT)
      .eq('workspace_id', workspaceId)
      .eq('status', 'pending')
      .eq('homework_batches.status', 'active')
      .eq('homework_batches.students.status', 'active')
      .lt('homework_batches.due_date', today)
    if (studentId) query = query.eq('homework_batches.student_id', studentId)
    return query.order('id').range(from, to)
  })
  if (error) throw error
  const rows = (data ?? []) as unknown as ApprovalItemRow[]
  rows.sort((a, b) => (one(a.homework_batches)?.due_date ?? '').localeCompare(one(b.homework_batches)?.due_date ?? ''))
  return groupApprovals(rows, 'batch')
}

export type PendingCheckIn = { student_id: string; student_full_name: string | null; last_check_in_at: string | null; pending_check_in_since: string | null }

/** Durum bildirimi bekleyen öğrenciler (web ile aynı: önce bildirimler oluşturulur). */
export async function loadPendingCheckIns(db: SupabaseClient, workspaceId: string): Promise<PendingCheckIn[]> {
  await db.rpc('ensure_student_check_ins', { p_workspace_id: workspaceId })
  const { data, error } = await db
    .from('teacher_student_overview_view')
    .select('student_id, student_full_name, last_check_in_at, pending_check_in_since')
    .eq('workspace_id', workspaceId)
    .not('pending_check_in_since', 'is', null)
  if (error) throw error
  return ((data ?? []) as PendingCheckIn[]).sort((a, b) => (a.pending_check_in_since ?? '').localeCompare(b.pending_check_in_since ?? ''))
}
