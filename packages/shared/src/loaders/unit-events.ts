import type { SupabaseClient } from '@supabase/supabase-js'
import { PREVIOUS_WORK_SOURCE } from '../book-map'
import { fetchAllRows } from '../fetch-all'
import { localDateString } from '../homework-status'
import type { AssignmentInput, CompletionInput } from '../exam-metrics'

// ÖDEV VE ÇÖZÜM OLAYLARI — sınav tabloları (konu ve müfredat) için ortak.
// Öğrencinin bütün kayıtları okunur, verilen birim kümesine göre süzülür.

type Nested<T> = T | T[] | null
const one = <T,>(v: Nested<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

export async function loadUnitEvents(
  db: SupabaseClient,
  workspaceId: string,
  studentId: string,
  unitSet: ReadonlySet<string>
): Promise<{ assignments: AssignmentInput[]; completions: CompletionInput[] }> {
  const [hw, done] = await Promise.all([
    fetchAllRows<{ id: string; book_test_id: string | null; status: string; homework_batch_id: string; homework_batches: Nested<{ created_at: string; student_id: string }> }>(
      (from, to) =>
        db
          .from('homework_items')
          .select('id, book_test_id, status, homework_batch_id, homework_batches!inner(created_at, student_id)')
          .eq('workspace_id', workspaceId)
          .eq('homework_batches.student_id', studentId)
          .order('id')
          .range(from, to)
    ),
    fetchAllRows<{ book_test_id: string; studied_on: string | null; completed_at: string }>((from, to) =>
      db
        .from('test_completions')
        .select('book_test_id, studied_on, completed_at')
        .eq('workspace_id', workspaceId)
        .eq('student_id', studentId)
        .eq('status', 'active')
        .neq('source', PREVIOUS_WORK_SOURCE)
        .order('id')
        .range(from, to)
    ),
  ])
  if (hw.error || done.error) throw new Error((hw.error ?? done.error)!.message)

  const assignments = hw.data
    // Aktif yükten çıkarılan kalem de VERİLMİŞ sayılır (Revize 5.0).
    .filter(h => h.book_test_id && unitSet.has(h.book_test_id))
    .map(h => ({
      unitId: h.book_test_id!,
      batchId: h.homework_batch_id,
      date: localDateString(new Date(one(h.homework_batches)!.created_at)),
      released: h.status === 'cancelled',
      open: h.status === 'pending' || h.status === 'pending_approval',
    }))
  const completions = done.data
    .filter(c => unitSet.has(c.book_test_id))
    // Olay tarihi esastır: öğrencinin çalışma günü, yoksa onay günü.
    .map(c => ({ unitId: c.book_test_id, date: c.studied_on ?? localDateString(new Date(c.completed_at)) }))

  return { assignments, completions }
}
