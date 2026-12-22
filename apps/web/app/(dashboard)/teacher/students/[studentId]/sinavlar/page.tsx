import type { Metadata } from 'next'
import Link from 'next/link'
import { CalendarClock, ClipboardCheck, Hourglass, Trophy } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatDateTr } from '@/lib/format'
import { todayDateString } from '@iz/shared/homework-status'
import { EmptyState } from '@/components/shared/empty-state'
import { getTeacherContext } from '@/lib/workspace'
import { attachExamCurriculum, loadScopeCandidates, loadStudentExams } from '@iz/shared/loaders/student-exams'
import { loadExamCurriculumTable } from '@iz/shared/loaders/exam-curriculum-table'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadCurriculumCatalog } from '@/lib/curriculum-catalog'
import { CurriculumTable } from './curriculum-table'
import { loadExamTopicTable } from '@iz/shared/loaders/exam-topic-table'
import { TopicTable } from './topic-table'
import { AddExamDialog } from './add-exam-dialog'
import { ExamCard, type ExamTiming } from './exam-card'
import { loadMockExams } from '@iz/shared/loaders/mock-exams'
import { MockExamSection } from './mock-exam-section'
import { AddMockExamDialog } from './add-mock-exam-dialog'
import type { MockExamType } from '@iz/shared/mock-exams'

export const metadata: Metadata = { title: 'Sınavlar' }
export const dynamic = 'force-dynamic'

// SINAVLAR (İz Revize 3.0): okul sınavı, sonucu ve sınavın kapsadığı
// konularda yapılan çalışma. Sonuç bir kanıttır, hüküm değildir: ekran
// sayıları yan yana koyar, yorum üretmez.

export default async function StudentExamsPage({
  params,
  searchParams,
}: {
  params: Promise<{ studentId: string }>
  searchParams: Promise<{ tur?: string }>
}) {
  const { studentId } = await params
  const tab = (await searchParams).tur === 'deneme' ? 'deneme' : 'okul'
  const { supabase, workspaceId } = await getTeacherContext()
  const [rawExams, scopes, mock, { data: student }, catalog] = await Promise.all([
    loadStudentExams(supabase, workspaceId, studentId),
    loadScopeCandidates(supabase, workspaceId, studentId),
    loadMockExams(supabase, studentId),
    supabase.from('students').select('exam_type').eq('id', studentId).maybeSingle(),
    loadCurriculumCatalog(supabase as unknown as SupabaseClient),
  ])
  // RESMÎ MÜFREDAT (186/188): sınav temaları ve soru → çıktı bağları.
  // Tablolar yoksa sınavlar bugünkü gibi konu tablosuyla görünür.
  const linked = await attachExamCurriculum(supabase as unknown as SupabaseClient, rawExams)
  const exams = linked.exams
  const courses = catalog.available && linked.available ? catalog.courses : []
  // Sınav eklerken öneri (188): kapsamın resmî dersi ve konuların bağları.
  // Okunamazsa öneri yok; seçim yine elle yapılır.
  const [scopeLinks, topicLinks] = courses.length
    ? await Promise.all([
        (supabase as unknown as SupabaseClient).from('academic_scopes').select('id, curriculum_course_id').eq('workspace_id', workspaceId),
        (supabase as unknown as SupabaseClient).from('topic_curriculum_links').select('topic_id, theme_id').eq('workspace_id', workspaceId),
      ])
    : [null, null]
  const scopeCourse: Record<string, string> = {}
  for (const r of (scopeLinks?.data ?? []) as { id: string; curriculum_course_id: string | null }[]) {
    if (r.curriculum_course_id) scopeCourse[r.id] = r.curriculum_course_id
  }
  const topicThemes: Record<string, string[]> = {}
  for (const r of (topicLinks?.data ?? []) as { topic_id: string; theme_id: string }[]) {
    topicThemes[r.topic_id] = [...new Set([...(topicThemes[r.topic_id] ?? []), r.theme_id])]
  }
  const allThemes = courses.flatMap(c => c.themes)
  // Deneme türü varsayılanı: öğrencinin sınav türü (LGS öğrencisinde LGS).
  const defaultMockType: MockExamType = String(student?.exam_type ?? '').toUpperCase().includes('LGS') ? 'LGS' : 'TYT'
  const lastTargets: Partial<Record<MockExamType, number>> = {}
  for (const e of mock.exams) if (e.targetNet !== null && lastTargets[e.examType] === undefined) lastTargets[e.examType] = e.targetNet
  // Konu tablosu her sınav için (Ekran 4); yeni veri girilmez, İz'deki
  // müfredat, eşleme, ödev ve onay kayıtlarından kurulur.
  const tables = await Promise.all(exams.map(e => loadExamTopicTable(supabase, workspaceId, studentId, e)))
  const curriculumTables = await Promise.all(
    exams.map(e => (e.themeIds?.length ? loadExamCurriculumTable(supabase as unknown as SupabaseClient, workspaceId, studentId, e, allThemes) : null))
  )
  // Öğrencinin kitapları: sınav tablosunda kitap sayfası bağlı değilse
  // "neden boş, nerede düzeltilir" uyarısı bu kitapların eşleme adımına götürür.
  const { data: assignedBooks } = curriculumTables.some(t => t && t.total.bookUnits === 0)
    ? await supabase.from('student_book_assignments').select('book_id, books(title)').eq('workspace_id', workspaceId).eq('student_id', studentId)
    : { data: [] }
  const bookLinks = [...new Map(((assignedBooks ?? []) as unknown as { book_id: string; books: { title: string } | { title: string }[] | null }[]).map(r => [r.book_id, (Array.isArray(r.books) ? r.books[0] : r.books)?.title ?? 'Kitap'])).entries()]
  const outcomesFor = (themeIds: string[] = []) =>
    allThemes.filter(t => themeIds.includes(t.id)).flatMap(t => t.outcomes.map(o => ({ id: o.id, themeId: t.id, code: o.code, text: o.text })))
  const topics = scopes.flatMap(s => s.items.map(i => ({ id: i.topicId, name: i.name })))
  const uniqTopics = [...new Map(topics.map(t => [t.id, t])).values()]

  // ZAMANLAMA: sınav günü ile bugün (yerel takvim günü). Kart durum
  // etiketini ve "sıradaki adım" kutusunu buna göre seçer.
  const dayNum = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number)
    return Date.UTC(y, m - 1, d) / 86_400_000
  }
  const today = dayNum(todayDateString())
  const timingOf = (e: (typeof exams)[number]): ExamTiming => {
    if (e.score !== null) return { kind: 'done' }
    const diff = dayNum(e.examDate) - today
    return diff > 0 ? { kind: 'upcoming', days: diff } : diff === 0 ? { kind: 'today' } : { kind: 'awaiting', days: -diff }
  }
  const timings = exams.map(timingOf)
  // Liste yeniden eskiye; en yakın yaklaşan sınav en üstte değilse bile
  // önce o, sonra sonuç bekleyen, sonra en son sonuç açılır.
  const nextUp = exams
    .map((e, i) => ({ e, t: timings[i], i }))
    .filter(x => x.t.kind === 'upcoming' || x.t.kind === 'today')
    .sort((a, b) => a.e.examDate.localeCompare(b.e.examDate))[0]
  const awaiting = exams.map((e, i) => ({ e, t: timings[i], i })).filter(x => x.t.kind === 'awaiting')
  const lastDone = exams.map((e, i) => ({ e, t: timings[i], i })).find(x => x.t.kind === 'done')
  const openIndex = awaiting[0]?.i ?? nextUp?.i ?? lastDone?.i ?? 0
  const base = `/teacher/students/${studentId}/sinavlar`

  return (
    <div className="max-w-5xl space-y-6 p-6 md:p-8">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b">
        <nav aria-label="Sınav türü" className="-mb-px flex gap-1">
          <TabLink href={base} active={tab === 'okul'} label="Okul sınavları" count={exams.length} />
          {mock.available && <TabLink href={`${base}?tur=deneme`} active={tab === 'deneme'} label="Deneme karnesi" count={mock.exams.length} />}
        </nav>
        <div className="pb-2">
          {tab === 'okul' ? (
            <AddExamDialog studentId={studentId} scopes={scopes} courses={courses} scopeCourse={scopeCourse} topicThemes={topicThemes} />
          ) : (
            <AddMockExamDialog studentId={studentId} defaultType={defaultMockType} lastTargets={lastTargets} />
          )}
        </div>
      </div>

      {tab === 'deneme' && mock.available ? (
        <MockExamSection exams={mock.exams} studentId={studentId} />
      ) : (
        <>
          {exams.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Summary
                icon={<CalendarClock className="size-4" aria-hidden />}
                label="Sıradaki sınav"
                value={nextUp ? (nextUp.t.kind === 'today' ? 'Bugün' : `${(nextUp.t as { days: number }).days} gün sonra`) : 'Planlı sınav yok'}
                sub={nextUp ? `${nextUp.e.name} · ${formatDateTr(nextUp.e.examDate)}` : 'Yeni sınavı “Sınav ekle” ile girin.'}
              />
              <Summary
                icon={<Hourglass className="size-4" aria-hidden />}
                label="Sonucu bekleyen"
                value={awaiting.length ? `${awaiting.length} sınav` : 'Yok'}
                sub={awaiting.length ? awaiting.map(x => x.e.name).join(', ') : 'Yapılan bütün sınavların sonucu girildi.'}
                tone={awaiting.length ? 'warning' : undefined}
              />
              <Summary
                icon={<Trophy className="size-4" aria-hidden />}
                label="Son sonuç"
                value={lastDone ? `${lastDone.e.score!.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} / ${lastDone.e.maxScore.toLocaleString('tr-TR')}` : '—'}
                sub={lastDone ? `${lastDone.e.name} · ${formatDateTr(lastDone.e.examDate)}` : 'Henüz sonuç girilmedi.'}
              />
            </div>
          )}

          {scopes.length === 0 && (
            <p className="rounded-lg border border-warning-border bg-warning-subtle px-4 py-3 text-sm text-warning-foreground">
              Sınav eklemek için önce öğrenciye Akademik Akış&apos;tan bir müfredat planı kurun; sınavın kapsamı oradan önerilir.
            </p>
          )}

          {exams.length === 0 ? (
            <div className="rounded-xl border bg-card">
              <EmptyState
                icon={ClipboardCheck}
                title="Henüz okul sınavı yok"
                description="Sınavı tarihi ve kapsamıyla ekleyin. İz, sınava kadar o konularda yapılan çalışmayı gösterir; sonucu sınavdan sonra aynı karta girersiniz."
              />
            </div>
          ) : (
            <div className="space-y-3">
              {exams.map((exam, i) => (
                <ExamCard
                  key={exam.id}
                  exam={exam}
                  studentId={studentId}
                  workspaceId={workspaceId}
                  topics={uniqTopics}
                  courses={courses}
                  outcomes={outcomesFor(exam.themeIds)}
                  suggestedThemeIds={[...new Set(exam.topicIds.flatMap(id => topicThemes[id] ?? []))]}
                  scopeCourseId={scopeCourse[exam.scopeId]}
                  timing={timings[i]}
                  defaultOpen={i === openIndex}
                >
                  {/* Sınavın teması varsa resmî müfredat tablosu; yoksa konu tablosu. */}
                  {curriculumTables[i] && curriculumTables[i]!.total.bookUnits === 0 && (
                    <div className="rounded-lg border border-warning-border bg-warning-subtle px-4 py-3 text-sm text-warning-foreground">
                      <p className="font-medium">Öğrencinin kitaplarında bu temalara bağlı sayfa yok.</p>
                      <p className="mt-1">
                        Tablo kitabın <b>resmî müfredat</b> bağını okur; “Konularınız” bağı burada sayılmaz. Kitabın Düzenle › Eşleme adımında
                        bölümleri ya da sayfa aralıklarını temalara bağlayın.
                      </p>
                      {bookLinks.length > 0 ? (
                        <p className="mt-2 flex flex-wrap gap-2">
                          {bookLinks.map(([id, title]) => (
                            <Link key={id} href={`/teacher/books/${id}/edit?adim=esleme#resmi`} className="rounded-md border border-warning-border bg-card px-2 py-1 text-xs font-medium text-foreground hover:bg-muted">
                              {title} → Eşle
                            </Link>
                          ))}
                        </p>
                      ) : (
                        <p className="mt-2">Öğrenciye henüz kitap atanmamış.</p>
                      )}
                    </div>
                  )}
                  {curriculumTables[i] ? (
                    <CurriculumTable
                      table={curriculumTables[i]!}
                      courseName={courses.find(c => c.themes.some(t => exam.themeIds?.includes(t.id)))?.name}
                      examDate={exam.examDate}
                      overall={exam.score === null ? null : { got: exam.score, max: exam.maxScore }}
                    />
                  ) : (
                    <TopicTable
                      table={tables[i]}
                      examDate={exam.examDate}
                      overall={exam.score === null ? null : { got: exam.score, max: exam.maxScore }}
                    />
                  )}
                </ExamCard>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function TabLink({ href, active, label, count }: { href: string; active: boolean; label: string; count: number }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm transition-colors',
        active ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
      )}
    >
      {label}
      <span className={cn('rounded-full px-1.5 text-xs tabular-nums', active ? 'bg-primary/10 text-primary' : 'bg-muted')}>{count}</span>
    </Link>
  )
}

function Summary({ icon, label, value, sub, tone }: { icon: React.ReactNode; label: string; value: string; sub: string; tone?: 'warning' }) {
  return (
    <div className={cn('rounded-xl border bg-card px-4 py-3', tone === 'warning' && 'border-warning-border bg-warning-subtle/60')}>
      <p className={cn('flex items-center gap-1.5 text-xs text-muted-foreground', tone === 'warning' && 'text-warning-foreground')}>
        {icon}
        {label}
      </p>
      <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
      <p className="truncate text-xs text-muted-foreground" title={sub}>
        {sub}
      </p>
    </div>
  )
}
