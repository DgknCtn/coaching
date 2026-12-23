import type { SupabaseClient } from '@supabase/supabase-js'
import type { TrailDay } from '../week-trail'
import type { ParentWeek } from '../parent-week'
import { loadHaftamView } from './haftam'
import { loadStudentProgress } from './student-progress'

// VELİ ÖZETİNİN ÜST BÖLÜMÜ (docs/mobil-ux-plan.md §6.3). Sayılar öğrencinin
// gördüğü haftayla aynı yükleyiciden; okuma velinin kendi yetkisiyle (RLS).

const CHART_WEEKS = 6

export interface ParentWeekView extends ParentWeek {
  today: string
  trail: TrailDay[] | null
  /** Son 6 haftada biten çalışma, eskiden yeniye. */
  weeks: { startsOn: string; delivered: number }[]
  /** Sıradaki ders ya da görüşme; planlanmadıysa null. */
  nextSessionAt: string | null
}

export async function loadParentWeek(db: SupabaseClient, ctx: { workspaceId: string; studentId: string }, now = new Date()): Promise<ParentWeekView> {
  const [week, progress, sessionRes] = await Promise.all([
    loadHaftamView(db, ctx, now),
    loadStudentProgress(db, ctx, now),
    db
      .from('student_service_session_view')
      .select('current_planned_at')
      .eq('student_id', ctx.studentId)
      .eq('workspace_id', ctx.workspaceId)
      .eq('status', 'planlandi')
      .gt('current_planned_at', now.toISOString())
      .order('current_planned_at')
      .limit(1)
      .maybeSingle(),
  ])
  if (sessionRes.error) throw sessionRes.error
  return {
    today: week?.today ?? '',
    trail: week?.trail ?? null,
    total: week?.total ?? 0,
    done: week?.delivered ?? 0,
    soFar: progress.weeks.at(-1)?.delivered ?? 0,
    lastSoFar: progress.lastWeekSoFar,
    weeks: progress.weeks.slice(-CHART_WEEKS),
    nextSessionAt: (sessionRes.data?.current_planned_at as string | undefined) ?? null,
  }
}
