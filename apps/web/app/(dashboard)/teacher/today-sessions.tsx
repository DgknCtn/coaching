import Link from 'next/link'

export interface TodaySession {
  id: string
  /** "17.00": sunucuda biçimlenir. */
  time: string
  kind: string
  studentId: string
  studentName: string
}

/** Bugünün dersleri: saat, öğrenci, tür. `null`: sorgu düştü, "ders yok" denmez. */
export function TodaySessions({ sessions }: { sessions: TodaySession[] | null }) {
  if (!sessions?.length) {
    return <p className="px-4 py-6 text-sm text-muted-foreground">{sessions ? 'Bugün planlı ders yok.' : 'Dersler şu an alınamadı.'}</p>
  }
  return (
    <ul className="divide-y">
      {sessions.map(s => (
        <li key={s.id}>
          <Link href={`/teacher/students/${s.studentId}/gorusmeler`} className="flex items-center gap-4 px-4 py-3 hover:bg-accent">
            <span className="text-sm font-semibold tabular-nums">{s.time}</span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{s.studentName}</span>
              <span className="block text-xs text-muted-foreground">{s.kind}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
