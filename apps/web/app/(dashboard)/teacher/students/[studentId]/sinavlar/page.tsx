import type { Metadata } from 'next'
import Link from 'next/link'
import { ClipboardCheck, Plus } from 'lucide-react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/shared/empty-state'
import { cn } from '@/lib/utils'
import { formatDayMonthTr as short } from '@/lib/format'
import { getTeacherContext } from '@/lib/workspace'
import { loadCurriculumCatalog } from '@/lib/curriculum-catalog'
import { todayDateString } from '@iz/shared/homework-status'
import { distributionsFor, hitsText, isThemeRow, unknownScenarioRows } from '@iz/shared/exam-distribution'
import { daysBetween } from '@iz/shared/exam-prep'
import { groupQuestions } from '@iz/shared/exam-paste'
import { gradeNumber, schoolCourseOf, schoolYearOf, slotFromName, slotKey, slotLabel, STANDARD_SLOTS, type ExamSlot } from '@iz/shared/exam-slots'
import { attachExamPlan, loadExamDistributions, type PlannedExam } from '@iz/shared/loaders/exam-distributions'
import { loadExamPrep } from '@iz/shared/loaders/exam-prep'
import { attachExamCurriculum, loadScopeCandidates, loadStudentExams } from '@iz/shared/loaders/student-exams'
import { loadMockExams } from '@iz/shared/loaders/mock-exams'
import type { MockExamType } from '@iz/shared/mock-exams'
import { AddMockExamDialog } from './add-mock-exam-dialog'
import { ExamEditor, type EditorData } from './exam-editor'
import { ExamFileButton } from './exam-file-button'
import { ExamList, type ExamListCourse, type ExamListRow } from './exam-list'
import { ExamView } from './exam-view'
import { MockExamSection } from './mock-exam-section'
import { ResultDialog } from './result-dialog'
import { ScoreBreakdown } from './score-breakdown'

export const metadata: Metadata = { title: 'Sınavlar' }
export const dynamic = 'force-dynamic'

// SINAVLAR (Revize 5.0). Yazılılar üç sütun: solda yazılılar, ortada ne
// çıkacak ve ne kadar çalışıldı, sağda seçilen konu. Yalnız seçili sınavın
// verisi okunur. Sonuç bir kanıttır, hüküm değildir: ekran yorum üretmez.

const fmt = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })
const weekday = (d: string) => new Intl.DateTimeFormat('tr-TR', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))
const isMakeup = (e: PlannedExam) => e.makeupOf !== null || /mazeret|telafi/i.test(e.name)
const slotOf = (e: PlannedExam): ExamSlot | null => (e.term && e.examNo ? { term: e.term, examNo: e.examNo } : slotFromName(e.name))

export default async function StudentExamsPage({
  params,
  searchParams,
}: {
  params: Promise<{ studentId: string }>
  searchParams: Promise<{ tur?: string; sinav?: string }>
}) {
  const { studentId } = await params
  const { tur, sinav } = await searchParams
  const tab = tur === 'deneme' ? 'deneme' : 'okul'
  const { supabase, workspaceId } = await getTeacherContext()
  const db = supabase as unknown as SupabaseClient
  const today = todayDateString()
  const year = schoolYearOf(today)
  const base = `/teacher/students/${studentId}/sinavlar`

  const [rawExams, planScopes, mock, { data: student }] = await Promise.all([
    loadStudentExams(supabase, workspaceId, studentId),
    loadScopeCandidates(supabase, workspaceId, studentId),
    loadMockExams(supabase, studentId),
    supabase.from('students').select('exam_type, grade_level').eq('id', studentId).maybeSingle(),
  ])
  const tabs = (action: React.ReactNode) => (
    <div className="flex flex-wrap items-end justify-between gap-3 border-b">
      <nav aria-label="Sınav türü" className="-mb-px flex gap-1">
        <TabLink href={base} active={tab === 'okul'} label="Yazılılar" count={rawExams.length} />
        {mock.available && <TabLink href={`${base}?tur=deneme`} active={tab === 'deneme'} label="Denemeler" count={mock.exams.length} />}
      </nav>
      <div className="pb-2">{action}</div>
    </div>
  )

  if (tab === 'deneme' && mock.available) {
    // Deneme türü varsayılanı: öğrencinin sınav türü (LGS öğrencisinde LGS).
    const defaultMockType: MockExamType = String(student?.exam_type ?? '').toUpperCase().includes('LGS') ? 'LGS' : 'TYT'
    const lastTargets: Partial<Record<MockExamType, number>> = {}
    for (const e of mock.exams) if (e.targetNet !== null && lastTargets[e.examType] === undefined) lastTargets[e.examType] = e.targetNet
    return (
      <div className="max-w-5xl space-y-6 p-6 md:p-8">
        {tabs(<AddMockExamDialog studentId={studentId} defaultType={defaultMockType} lastTargets={lastTargets} />)}
        <MockExamSection exams={mock.exams} studentId={studentId} />
      </div>
    )
  }

  const [catalog, linked, dist, scopesRes, topicLinks, booksRes] = await Promise.all([
    loadCurriculumCatalog(db),
    attachExamCurriculum(db, rawExams),
    loadExamDistributions(db, { schoolYear: year }),
    db.from('academic_scopes').select('id, name, subject, level_exam, curriculum_course_id').eq('workspace_id', workspaceId).eq('active', true).order('sort_order').order('name'),
    db.from('topic_curriculum_links').select('topic_id, theme_id').eq('workspace_id', workspaceId),
    db.from('student_book_assignments').select('book_id, scope_id, status, books(title)').eq('workspace_id', workspaceId).eq('student_id', studentId),
  ])
  if (scopesRes.error) throw scopesRes.error
  const { exams } = await attachExamPlan(db, linked.exams)
  const courses = catalog.available && linked.available ? catalog.courses : []

  // DERSLER: öğrencinin planında, kitabında ya da sınavında olan okul
  // dersleri. Hiçbiri yoksa sınıfının bütün dersleri.
  type ScopeRow = { id: string; name: string; subject: string | null; level_exam: string | null; curriculum_course_id: string | null }
  const allScopes = (scopesRes.data ?? []) as ScopeRow[]
  const grade = gradeNumber(student?.grade_level)
  const bookRows = (booksRes.data ?? []) as unknown as { book_id: string; scope_id: string | null; status: string; books: { title: string } | { title: string }[] | null }[]
  const examScopes = new Set(exams.map(e => e.scopeId))
  const touched = new Set([...planScopes.map(s => s.id), ...bookRows.filter(b => b.status !== 'archived').map(b => b.scope_id)])
  const infoOf = (s: ScopeRow) => schoolCourseOf({ name: s.name, subject: s.subject, levelExam: s.level_exam })
  const school = allScopes.filter(s => {
    const c = infoOf(s)
    return c && (!grade || c.grade === grade)
  })
  const mine = school.filter(s => touched.has(s.id) || examScopes.has(s.id))
  const listed = [...(mine.length ? mine : school), ...allScopes.filter(s => examScopes.has(s.id) && !school.includes(s))]
  // Ekleme penceresi: önce listelenenler, sonra sınıfın öteki dersleri ve
  // müfredat planındaki kapsamlar.
  const plan = new Map(planScopes.map(s => [s.id, s.items]))
  const editable = [...new Set([...listed, ...school, ...allScopes.filter(s => plan.has(s.id))])]
  const scopeName = new Map([...allScopes.map(s => [s.id, s.name] as const), ...exams.map(e => [e.scopeId, e.scopeName] as const)])
  const topicThemes: Record<string, string[]> = {}
  for (const r of (topicLinks.data ?? []) as { topic_id: string; theme_id: string }[]) {
    topicThemes[r.topic_id] = [...new Set([...(topicThemes[r.topic_id] ?? []), r.theme_id])]
  }
  const editor: EditorData = {
    studentId,
    today,
    courses,
    distributions: dist.distributions,
    scopes: editable.map(s => ({ id: s.id, name: s.name, subject: s.subject, levelExam: s.level_exam, items: plan.get(s.id) ?? [] })),
    scopeCourse: Object.fromEntries(allScopes.filter(s => s.curriculum_course_id).map(s => [s.id, s.curriculum_course_id!])),
    topicThemes,
    exams: exams.filter(e => !isMakeup(e)).map(e => ({ id: e.id, scopeId: e.scopeId, label: `${e.name} · ${short(e.examDate)}`, slot: slotOf(e) })),
  }

  // SOL SÜTUN
  const examIds = new Set(exams.map(e => e.id))
  const makeups = (id: string) => exams.filter(e => e.makeupOf === id).sort((a, b) => a.examDate.localeCompare(b.examDate))
  const rowOf = (e: PlannedExam, label: string, indent = false): ExamListRow => {
    const days = daysBetween(today, e.examDate)
    const common = { key: e.id, label, examId: e.id, slot: null, indent }
    if (e.score !== null) return { ...common, value: fmt(e.score), tone: 'score' }
    if (makeups(e.id).length) return { ...common, value: 'girmedi', tone: 'score' }
    if (days > 0) return { ...common, value: `${short(e.examDate)} · ${days} gün`, tone: 'date' }
    return days === 0 ? { ...common, value: 'bugün', tone: 'date' } : { ...common, value: 'sonuç bekliyor', tone: 'waiting' }
  }
  const withMakeups = (e: PlannedExam, label: string): ExamListRow[] => [rowOf(e, label), ...makeups(e.id).map(m => rowOf(m, m.name, true))]
  const list: ExamListCourse[] = listed.map(s => {
    const info = infoOf(s)
    const own = exams.filter(e => e.scopeId === s.id && !(e.makeupOf && examIds.has(e.makeupOf)))
    const used = new Set<string>()
    const rows: ExamListRow[] = []
    for (const slot of info ? STANDARD_SLOTS : []) {
      const here = own.filter(e => {
        const x = slotOf(e)
        return !isMakeup(e) && x && slotKey(x) === slotKey(slot) && schoolYearOf(e.examDate) === year
      })
      here.forEach(e => used.add(e.id))
      if (here.length === 0) rows.push({ key: `${s.id}:${slotKey(slot)}`, label: slotLabel(slot), examId: null, slot, value: 'tarih girilmedi', tone: 'empty' })
      else for (const e of here) rows.push(...withMakeups(e, here.length > 1 ? e.name : slotLabel(slot)))
    }
    for (const e of own.filter(e => !used.has(e.id)).sort((a, b) => b.examDate.localeCompare(a.examDate))) rows.push(...withMakeups(e, e.name))
    return { scopeId: s.id, name: info && (!grade || info.grade === grade) ? info.subject : s.name, rows }
  })

  // SEÇİLİ SINAV: adresteki; yoksa sıradaki, sonra sonuç bekleyen, sonra son sonuç.
  const byDate = [...exams].sort((a, b) => a.examDate.localeCompare(b.examDate))
  const exam =
    exams.find(e => e.id === sinav) ??
    byDate.find(e => e.score === null && e.examDate >= today) ??
    byDate.findLast(e => e.score === null) ??
    byDate.at(-1)

  const addButton = editor.scopes.length > 0 && (
    <ExamEditor data={editor} trigger={<Button size="sm"><Plus /> Sınav ekle</Button>} preset={exam ? { scopeId: exam.scopeId, slot: nextSlot(exam) } : undefined} />
  )
  const header = tabs(addButton)
  if (editor.scopes.length === 0) {
    return (
      <div className="mx-auto max-w-[1500px] space-y-6 p-6 md:p-8">
        {header}
        <p className="rounded-lg border border-warning-border bg-warning-subtle px-4 py-3 text-sm text-warning-foreground">
          Sınav eklemek için önce öğrenciye Konu akışı&apos;tan bir müfredat planı kurun ya da Müfredat bölümünde sınıfının dersini açın.
        </p>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[1500px] space-y-6 p-4 md:p-8">
      {header}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[17rem_minmax(0,1fr)] xl:grid-rows-[auto_1fr] min-[88rem]:grid-cols-[17rem_minmax(0,1fr)_18rem] min-[88rem]:grid-rows-1 min-[106rem]:grid-cols-[20rem_minmax(0,1fr)_22rem]">
        <ExamList courses={list} selectedId={exam?.id ?? null} base={base} subtitle={[student?.grade_level && grade ? `${grade}. sınıf` : null, year].filter(Boolean).join(' · ')} editor={editor} />
        {exam ? (
          <SelectedExam key={exam.id} exam={exam} />
        ) : (
          <div className="rounded-xl border bg-card min-[88rem]:col-span-2">
            <EmptyState icon={ClipboardCheck} title="Henüz yazılı yok" description="Soldan bir yazılıya dokunup tarihini girin. İz, sınavda ne çıkacağını ve o konularda ne kadar çalışıldığını gösterir." />
          </div>
        )}
      </div>
    </div>
  )

  async function SelectedExam({ exam }: { exam: PlannedExam }) {
    // "Bugün beklenen" aynı dersin ÖNCEKİ yazılısından başlar; mazeret ve
    // yerine geçtiği sınav birbirinin öncesi sayılmaz.
    const previous = byDate.findLast(e => e.scopeId === exam.scopeId && e.examDate < exam.examDate && !isMakeup(e) && e.id !== exam.makeupOf)
    const shortLabels = new Map(dist.distributions.flatMap(d => d.rows.filter(r => r.outcomeId).map(r => [r.outcomeId!, r.label] as const)))
    const prep = await loadExamPrep(db, workspaceId, studentId, { exam, previousExamDate: previous?.examDate ?? null, today, courses, shortLabels })
    const days = daysBetween(today, exam.examDate)
    const hasResult = exam.score !== null
    const info = schoolCourseOf({ name: scopeName.get(exam.scopeId) ?? '', ...(allScopes.find(s => s.id === exam.scopeId) ?? {}), levelExam: allScopes.find(s => s.id === exam.scopeId)?.level_exam })
    const courseName = info ? `${info.grade}. Sınıf ${info.subject}` : exam.scopeName

    // SONUÇTAN SONRA: konu bir sonraki yazılının senaryolarında var mı?
    const nextNotes: Record<string, string> = {}
    const next = nextSlot(exam)
    if (hasResult && info && next) {
      const scenarios = distributionsFor(dist.distributions, { course: info, slot: next, schoolYear: year }).filter(d => d.kind === 'meb_senaryo')
      for (const r of unknownScenarioRows(scenarios, () => undefined).filter(isThemeRow)) {
        nextNotes[`theme:${r.themeId}`] = `Bu konu ${next.term}. dönem ${next.examNo}. yazılıda da çıkabilir: ${hitsText(r.scenarioHits!, r.scenarioTotal!)} var.`
      }
    }
    const outcomes = courses
      .flatMap(c => c.themes)
      .filter(t => exam.themeIds?.includes(t.id))
      .flatMap(t => t.outcomes.map(o => ({ id: o.id, themeId: t.id, code: o.code, text: o.text })))
    const topics = [...new Map(planScopes.flatMap(s => s.items.map(i => [i.topicId, { id: i.topicId, name: i.name }] as const))).values()]
    const books = [...new Map(bookRows.filter(b => b.status !== 'archived').map(b => [b.book_id, (Array.isArray(b.books) ? b.books[0] : b.books)?.title ?? 'Kitap'])).entries()].map(([id, title]) => ({ id, title }))
    const waiting = !hasResult && days <= 0
    return (
      <ExamView
        prep={prep}
        title={`${courseName}, ${exam.name}`}
        dateLine={[`${short(exam.examDate)} ${exam.examDate.slice(0, 4)}, ${weekday(exam.examDate)}`, hasResult ? null : days > 0 ? `${days} gün kaldı` : days === 0 ? 'bugün' : 'sonuç bekliyor'].filter(Boolean).join(' · ')}
        hasResult={hasResult}
        score={hasResult ? { got: exam.score!, max: exam.maxScore } : null}
        sourceLine={exam.rowsMode === 'bilinmiyor' ? `senaryo belli değil · ${exam.rowsSource ?? ''}`.replace(/ · $/, '') : exam.rowsSource}
        hasSource={exam.rows.length > 0 && exam.rowsMode !== 'bilinmiyor'}
        nextNotes={nextNotes}
        studentId={studentId}
        bookLinks={books}
        resultButton={<ResultDialog exam={exam} studentId={studentId} workspaceId={workspaceId} topics={topics} outcomes={outcomes} prominent={waiting} />}
        editButton={
          <ExamEditor data={editor} exam={exam} slot={slotOf(exam)} trigger={<Button size="xs" variant="ghost" className="text-primary">{hasResult || exam.rowsMode === 'dagilim' ? 'Değiştir' : 'Senaryo seç'}</Button>} />
        }
        notice={
          waiting ? (
            <p className="rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-sm">
              {days === 0 ? 'Sınav bugün.' : 'Sınav yapıldı.'} Puanı ve varsa OYSS soru dökümünü “Sonuç ekle” ile girin.
            </p>
          ) : undefined
        }
        resultDetail={
          hasResult ? (
            <details className="group border-t pt-3">
              <summary className="cursor-pointer text-sm font-medium">
                Soru dökümü · sınav dosyası · sınıf ortalaması: {exam.classAverage === null ? 'bilinmiyor' : fmt(exam.classAverage)}
              </summary>
              <div className="mt-3 space-y-3">
                {exam.source === 'OYSS' && <p className="text-xs text-muted-foreground">Kaynak: OYSS</p>}
                {exam.filePath ? <ExamFileButton filePath={exam.filePath} /> : <p className="text-xs text-muted-foreground">Dosya eklenmemiş.</p>}
                {exam.questions.length > 0 ? (
                  <ScoreBreakdown groups={groupQuestions(exam.questions)} topicName={new Map(topics.map(t => [t.id, t.name]))} />
                ) : (
                  <p className="text-xs text-muted-foreground">Soru dökümü girilmedi; konu puanı için OYSS tablosunu “Sonucu düzenle”den ekleyin.</p>
                )}
              </div>
            </details>
          ) : undefined
        }
      />
    )
  }

  function nextSlot(e: PlannedExam): ExamSlot | null {
    const s = slotOf(e)
    const i = s ? STANDARD_SLOTS.findIndex(x => slotKey(x) === slotKey(s)) : -1
    return i >= 0 ? (STANDARD_SLOTS[i + 1] ?? null) : null
  }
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
