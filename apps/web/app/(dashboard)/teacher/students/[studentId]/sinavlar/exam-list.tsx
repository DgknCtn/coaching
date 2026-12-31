import Link from 'next/link'
import { cn } from '@/lib/utils'
import { ExamEditor, type EditorData } from './exam-editor'

// SOL SÜTUN (Revize 5.0): okul dersleri ve yazılı yerleri. Not varsa not,
// yoksa tarih ve kalan gün, o da yoksa "tarih girilmedi". Mazeret, yerine
// geçtiği yazılının altında durur.

export interface ExamListRow {
  key: string
  label: string
  /** Kayıtlı sınav; yoksa yer boş ve ekleme penceresi açılır. */
  examId: string | null
  slot: { term: 1 | 2; examNo: number } | null
  value: string
  tone: 'score' | 'date' | 'waiting' | 'empty'
  indent?: boolean
}
export interface ExamListCourse {
  scopeId: string
  name: string
  rows: ExamListRow[]
}

const VALUE: Record<ExamListRow['tone'], string> = {
  score: 'font-semibold',
  date: 'font-medium',
  waiting: 'font-medium text-warning-foreground',
  empty: 'text-muted-foreground',
}

export function ExamList({ courses, selectedId, base, subtitle, editor }: {
  courses: ExamListCourse[]
  selectedId: string | null
  base: string
  subtitle: string
  editor: EditorData
}) {
  return (
    <nav aria-label="Yazılılar" className="rounded-xl border bg-card p-3">
      <div className="flex items-baseline justify-between gap-2 px-2 pb-2">
        <h2 className="font-semibold">Yazılılar</h2>
        <span className="text-xs text-muted-foreground">{subtitle}</span>
      </div>
      <div className="space-y-1">
        {courses.map(c => (
          <section key={c.scopeId} aria-label={c.name} className={cn('rounded-lg px-2 py-2', c.rows.some(r => r.examId && r.examId === selectedId) && 'bg-primary/10')}>
            <h3 className="text-sm font-semibold">{c.name}</h3>
            <ul className="mt-0.5">
              {c.rows.map(r => {
                const active = r.examId !== null && r.examId === selectedId
                const cls = cn('flex w-full items-baseline justify-between gap-2 rounded-md px-1 py-1 text-left text-xs hover:bg-muted', r.indent && 'pl-4', active && 'font-semibold')
                const body = (
                  <>
                    <span className={cn('min-w-0 truncate', !active && 'text-muted-foreground')}>{r.label}</span>
                    <span className={cn('shrink-0 tabular-nums', VALUE[r.tone], active && r.tone === 'date' && 'text-primary')}>{r.value}</span>
                  </>
                )
                return (
                  <li key={r.key}>
                    {r.examId ? (
                      <Link href={`${base}?sinav=${r.examId}#yazili`} aria-current={active ? 'true' : undefined} className={cls}>
                        {body}
                      </Link>
                    ) : (
                      <ExamEditor data={editor} preset={{ scopeId: c.scopeId, slot: r.slot }} trigger={<button type="button" className={cls} aria-label={`${c.name} ${r.label}: tarih gir`}>{body}</button>} />
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
      {editor.scopes.length > 0 && (
        <ExamEditor
          data={editor}
          preset={{ scopeId: courses.find(c => c.rows.some(r => r.examId === selectedId))?.scopeId ?? editor.scopes[0].id, slot: null, type: 'mazeret' }}
          trigger={<button type="button" className="mt-1 rounded-md px-3 py-1.5 text-xs font-medium text-primary hover:underline">+ Mazeret ya da ek sınav</button>}
        />
      )}
    </nav>
  )
}
