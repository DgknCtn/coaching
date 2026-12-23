import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '../fetch-all'
import { localDateString } from '../homework-status'
import { isoWeekKey, weekDays, weekRange } from '../iso-week'
import { weekTrailDays, type TrailDay } from '../week-trail'

type Row = { planned_for_date: string | null; submitted_at: string | null; homework_batches: { student_id: string } | { student_id: string }[] }

/**
 * Bütün öğrencilerin haftanın izi, tek sorguda ("Kim nerede?" tablosu).
 * Kural öğrencinin Haftam'ındaki izle aynıdır (`weekTrailDays`): açık haftanın
 * iptal edilmemiş işleri. Bu haftaya değmeyen öğrenci haritada yoktur; sorgu
 * düşerse null döner, boş hafta gibi gösterilmez.
 */
export async function loadWeekTrails(
  db: SupabaseClient,
  workspaceId: string,
  now: Date = new Date(),
  studentId?: string
): Promise<Map<string, TrailDay[]> | null> {
  const key = isoWeekKey(now)
  const dates = weekDays(key)
  const { from: start, to: end } = weekRange(key)
  const { data, error } = await fetchAllRows<Row>((from, to) => {
    const q = db
      .from('homework_items')
      .select('id, planned_for_date, submitted_at, homework_batches!inner(student_id, status, weekly_flows!inner(status))')
      .eq('workspace_id', workspaceId)
      .eq('homework_batches.status', 'active')
      .eq('homework_batches.weekly_flows.status', 'active')
      .neq('status', 'cancelled')
      .or(
        `and(planned_for_date.gte.${dates[0]},planned_for_date.lte.${dates[6]}),and(submitted_at.gte.${start.toISOString()},submitted_at.lt.${end.toISOString()})`
      )
    return (studentId ? q.eq('homework_batches.student_id', studentId) : q).order('id').range(from, to)
  })
  if (error) return null
  const works = new Map<string, { plannedForDate: string | null; deliveredOn: string | null }[]>()
  for (const r of data) {
    const batch = Array.isArray(r.homework_batches) ? r.homework_batches[0] : r.homework_batches
    if (!batch) continue
    const list = works.get(batch.student_id) ?? []
    list.push({ plannedForDate: r.planned_for_date, deliveredOn: r.submitted_at ? localDateString(new Date(r.submitted_at)) : null })
    works.set(batch.student_id, list)
  }
  return new Map([...works].map(([id, list]) => [id, weekTrailDays(dates, list)]))
}
