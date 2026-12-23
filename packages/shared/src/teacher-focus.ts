import type { loadTeacherToday, RosterRow, TodaySession } from './loaders/teacher-today'

// ÖĞRETMENİN TEK ANA İŞİ (docs/mobil-ux-plan.md §6.1): onay bekleyen →
// yaklaşan ders → geride kalan öğrenci → her şey yolunda.

type Today = Pick<Awaited<ReturnType<typeof loadTeacherToday>>, 'approvalCount' | 'sessions' | 'roster'>

export type TeacherFocus =
  | { kind: 'approvals' }
  | { kind: 'session'; session: TodaySession }
  | { kind: 'behind'; student: RosterRow }
  | { kind: 'calm' }

export function teacherFocus({ approvalCount, sessions, roster }: Today, now: Date = new Date()): TeacherFocus {
  if (approvalCount > 0) return { kind: 'approvals' }
  const session = sessions?.find(s => new Date(s.at) > now)
  if (session) return { kind: 'session', session }
  const student = roster.find(r => r.status === 'mudahale' || r.status === 'geride')
  return student ? { kind: 'behind', student } : { kind: 'calm' }
}
