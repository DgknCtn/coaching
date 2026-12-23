import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '../fetch-all'
import { localDateString } from '../homework-status'
import { workStreak, type Streak, type StreakWork } from '../streak'

// ÖĞRENCİNİN BİRİKİMİ (mobil-ux-plan §3, §6.2, §8): seri, palamut ve son
// haftalar. Bütün geçmişi okur, bu yüzden Haftam'dan ayrı ve seyrek
// yenilenir; bitirilen iş `addDelivery` ile hemen işlenir.

const WEEKS = 8
const DAY_MS = 86_400_000

export interface StudentProgress {
  streak: Streak
  /** Palamut: gönderilen her çalışma bir tane. Harcanmaz, yarıştırılmaz. */
  acorns: number
  deliveredToday: boolean
  /** Son 8 hafta, eskiden yeniye; son öğe bu hafta. */
  weeks: { startsOn: string; delivered: number }[]
  /** Geçen haftanın pazartesisinden bugünkü gününe kadar gönderilen. */
  lastWeekSoFar: number
}

interface BatchRow {
  created_at: string
  due_date: string
  homework_items: { submitted_at: string | null; status: string }[]
}

const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
const mondayOf = (date: string) => addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7))

export async function loadStudentProgress(db: SupabaseClient, ctx: { studentId: string; workspaceId: string }, now = new Date()): Promise<StudentProgress> {
  const { data: batches, error } = await fetchAllRows<BatchRow>((from, to) =>
    db
      .from('homework_batches')
      .select('created_at, due_date, homework_items(submitted_at, status)')
      .eq('workspace_id', ctx.workspaceId)
      .eq('student_id', ctx.studentId)
      .order('id')
      .range(from, to)
  )
  if (error) throw error
  const today = localDateString(now)
  // Aktif yükten çıkarılan iş (cancelled) açık sayılmaz; gönderilmişse sayılır.
  const works: StreakWork[] = batches.flatMap(b =>
    b.homework_items
      .filter(i => i.submitted_at || i.status !== 'cancelled')
      .map(i => ({
        givenOn: localDateString(new Date(b.created_at)),
        dueOn: b.due_date,
        deliveredOn: i.submitted_at ? localDateString(new Date(i.submitted_at)) : null,
      }))
  )
  const delivered = works.flatMap(w => (w.deliveredOn ? [w.deliveredOn] : []))
  const thisWeek = mondayOf(today)
  const perWeek = new Map(Array.from({ length: WEEKS }, (_, i) => [addDays(thisWeek, (i - WEEKS + 1) * 7), 0]))
  for (const day of delivered) {
    const week = mondayOf(day)
    if (perWeek.has(week)) perWeek.set(week, perWeek.get(week)! + 1)
  }
  return {
    streak: workStreak(works, today),
    acorns: delivered.length,
    deliveredToday: delivered.includes(today),
    lastWeekSoFar: delivered.filter(d => d >= addDays(thisWeek, -7) && d <= addDays(today, -7)).length,
    weeks: [...perWeek].map(([startsOn, count]) => ({ startsOn, delivered: count })),
  }
}

/** Şimdi bitirilen `count` iş işlenmiş hâl; sunucudan yeniden okumayı beklemez. */
export function addDelivery(p: StudentProgress, count: number): StudentProgress {
  const current = p.streak.current + (p.deliveredToday ? 0 : 1)
  const last = p.weeks.length - 1
  return {
    ...p,
    streak: { current, longest: Math.max(current, p.streak.longest) },
    acorns: p.acorns + count,
    deliveredToday: true,
    weeks: p.weeks.map((w, i) => (i === last ? { ...w, delivered: w.delivered + count } : w)),
  }
}
