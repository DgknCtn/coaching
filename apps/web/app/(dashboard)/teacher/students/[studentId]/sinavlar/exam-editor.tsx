'use client'

import { useMemo, useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Loader2, Plus, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { cn } from '@/lib/utils'
import { formatDayMonthTr } from '@/lib/format'
import type { CurriculumCourse } from '@iz/shared/curriculum-catalog'
import { distributionLabel, distributionsFor, hitsText, isThemeRow, rowsFromDistribution, totalQuestions, unknownScenarioRows, type ExamDistribution, type ExamRow, type RowsMode } from '@iz/shared/exam-distribution'
import { sameSubject, schoolCourseOf, schoolYearOf, slotKey, slotLabel, STANDARD_SLOTS, themesUntil, type ExamSlot } from '@iz/shared/exam-slots'
import type { PlannedExam } from '@iz/shared/loaders/exam-distributions'
import { suggestScope } from '@iz/shared/loaders/student-exams'
import { deleteExamAction, saveExamPlanAction } from './actions'
import { RowPicker, type RowOption } from '@/components/exams/row-picker'
import { ThemePicker, guessCourse } from './theme-picker'

// SINAV EKLE / DÜZENLE (Revize 5.0 · madde 3, 4): yazılı ve dağılım
// seçilir; tarih, konular ve soru sayıları dolar. Hepsi elle değişir ve
// yalnız bu sınavda değişir. Dağılım seçmeden kayıt bugünkü gibi mümkün.

export interface EditorScope {
  id: string
  name: string
  subject: string | null
  levelExam: string | null
  /** Öğrencinin bu dersteki müfredat planı. */
  items: { topicId: string; name: string; startDate: string; endDate: string }[]
}
export interface EditorData {
  studentId: string
  today: string
  scopes: EditorScope[]
  courses: CurriculumCourse[]
  /** Kapsam → resmî ders (188). */
  scopeCourse: Record<string, string>
  /** Konu → temalar (188). */
  topicThemes: Record<string, string[]>
  distributions: ExamDistribution[]
  /** Mazeretin yerine geçebileceği sınavlar. */
  exams: { id: string; scopeId: string; label: string; slot: ExamSlot | null }[]
}

type Choice = 'yok' | 'bilinmiyor' | 'elle' | 'kayitli' | `d:${string}`
type SlotType = string // "1-2" | "mazeret" | "ek"

const themeNameOf = (courses: CurriculumCourse[]) => {
  const m = new Map(courses.flatMap(c => c.themes.map(t => [t.id, t.name] as const)))
  return (id: string) => m.get(id)
}

export function ExamEditor({ data, exam, slot, preset, trigger }: {
  data: EditorData
  /** Doluysa düzenleme. */
  exam?: PlannedExam
  /** Düzenlenen sınavın yeri (kayıtta boşsa adından okunan). */
  slot?: ExamSlot | null
  preset?: { scopeId: string; slot: ExamSlot | null; type?: SlotType }
  trigger: React.ReactElement
}) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{exam ? 'Sınavı düzenle' : 'Sınav ekle'}</DialogTitle>
        </DialogHeader>
        <EditorForm data={data} exam={exam} slot={slot ?? null} preset={preset} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}

function EditorForm({ data, exam, slot, preset, onDone }: { data: EditorData; exam?: PlannedExam; slot: ExamSlot | null; preset?: { scopeId: string; slot: ExamSlot | null; type?: SlotType }; onDone: () => void }) {
  const { courses } = data
  const [pending, start] = useTransition()
  const [confirming, setConfirming] = useState(false)
  const [scopeId, setScopeId] = useState(exam?.scopeId ?? preset?.scopeId ?? data.scopes[0]?.id ?? '')
  const [type, setType] = useState<SlotType>(() => {
    if (exam) return exam.makeupOf ? 'mazeret' : slot ? slotKey(slot) : 'ek'
    return preset?.type ?? (preset?.slot ? slotKey(preset.slot) : '1-1')
  })
  const [makeupOf, setMakeupOf] = useState(exam?.makeupOf ?? '')
  const [nameEdit, setName] = useState<string | null>(exam?.name ?? null)
  const [dateEdit, setDate] = useState<string | null>(exam?.examDate ?? null)
  const [choiceEdit, setChoice] = useState<Choice | null>(exam ? (exam.rows.length ? 'kayitli' : 'yok') : null)
  const [rowsEdit, setRows] = useState<ExamRow[] | null>(exam?.rows.length ? exam.rows : null)
  const [topicsEdit, setTopics] = useState<Set<string> | null>(exam ? new Set(exam.topicIds) : null)
  const [themesEdit, setThemes] = useState<Set<string> | null>(exam ? new Set(exam.themeIds ?? []) : null)

  const scope = data.scopes.find(s => s.id === scopeId)
  const school = scope ? schoolCourseOf(scope) : null
  const autoCourse = data.scopeCourse[scopeId] ?? (school ? courses.find(c => c.grade === school.grade && sameSubject(c.subject, school.subject))?.id : undefined) ?? guessCourse(courses, scope?.name ?? '')
  const [courseEdit, setCourse] = useState<string | null>(() => (exam ? (courses.find(c => c.themes.some(t => exam.themeIds?.includes(t.id)))?.id ?? null) : null))
  const courseId = courseEdit ?? autoCourse
  const course = courses.find(c => c.id === courseId)

  const replaced = data.exams.find(e => e.id === makeupOf)
  const theSlot: ExamSlot | null = type === 'mazeret' ? (replaced?.slot ?? null) : (STANDARD_SLOTS.find(s => slotKey(s) === type) ?? null)
  const year = schoolYearOf(dateEdit || data.today)
  const options = useMemo(
    () => (school && theSlot ? distributionsFor(data.distributions, { course: school, slot: theSlot, schoolYear: year }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.distributions, scopeId, theSlot?.term, theSlot?.examNo, year]
  )
  const scenarios = options.filter(d => d.kind === 'meb_senaryo')
  const others = options.filter(d => d.kind !== 'meb_senaryo')
  // Tablo varsa senaryo belli olana kadar "Bilinmiyor"; tek dağılım varsa o.
  const choice: Choice = choiceEdit ?? (scenarios.length > 1 ? 'bilinmiyor' : options.length === 1 ? `d:${options[0].id}` : 'yok')
  const picked = choice.startsWith('d:') ? options.find(d => `d:${d.id}` === choice) : undefined
  const autoRows = picked ? rowsFromDistribution(picked) : choice === 'bilinmiyor' ? unknownScenarioRows(scenarios, themeNameOf(courses)) : []
  const rows = rowsEdit ?? autoRows
  const officialDate = (picked ?? scenarios.find(d => d.examDate) ?? others.find(d => d.examDate))?.examDate ?? ''
  const date = dateEdit ?? (type === 'mazeret' ? '' : officialDate)
  const autoName = type === 'mazeret' ? (theSlot ? `${slotLabel(theSlot)} mazereti` : 'Mazeret sınavı') : theSlot ? slotLabel(theSlot) : ''
  const name = nameEdit ?? autoName

  const suggestion = scope && date ? suggestScope(scope.items, date) : []
  const topics = topicsEdit ?? new Set(suggestion.filter(s => s.suggested).map(s => s.topicId))
  const courseThemes = new Set(course?.themes.map(t => t.id) ?? [])
  const linkedThemes = [...topics].flatMap(id => data.topicThemes[id] ?? []).filter(id => courseThemes.has(id))
  const themes = themesEdit ?? new Set(linkedThemes.length ? linkedThemes : course && (date || !exam) ? themesUntil(course.themes, date || data.today).map(t => t.id) : [])

  const choose = (c: Choice) => {
    setChoice(c)
    setRows(c === 'elle' ? rows.filter(r => !isThemeRow(r)).map(r => ({ ...r, scenarioHits: null, scenarioTotal: null })) : null)
  }
  const resetFor = () => {
    setChoice(null)
    setRows(null)
    if (!exam) setDate(null)
  }
  const edit = (i: number, patch: Partial<ExamRow>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)))
  // Tema, "bilinmiyor"da kendi satırıyla durur; listede çıktılar gösterilir.
  const removeRow = (row: ExamRow) => {
    const next = rows.filter(r => r !== row)
    setRows(next.filter(r => !isThemeRow(r) || next.some(x => !isThemeRow(x) && x.themeId === r.themeId)))
  }

  const rowOptions: RowOption[] = [
    ...(course?.themes.flatMap(t => [
      { key: `t:${t.id}`, group: t.name, label: `${t.name} (tema geneli)`, row: { label: t.name, themeId: t.id, outcomeId: null, topicId: null } },
      ...t.outcomes.map(o => ({ key: `o:${o.id}`, group: t.name, label: o.text ?? o.code, row: { label: (o.text ?? o.code).slice(0, 300), themeId: t.id, outcomeId: o.id, topicId: null } })),
    ]) ?? []),
    ...(course ? [] : (scope?.items ?? []).map(i => ({ key: `k:${i.topicId}`, group: 'Müfredat konuları', label: i.name, row: { label: i.name, themeId: null, outcomeId: null, topicId: i.topicId } }))),
  ]

  function save() {
    const mode: RowsMode | null = rows.length === 0 ? null : choice === 'kayitli' ? (exam?.rowsMode ?? 'elle') : choice === 'bilinmiyor' ? 'bilinmiyor' : picked ? 'dagilim' : 'elle'
    const source = choice === 'kayitli' ? (exam?.rowsSource ?? null) : picked ? distributionLabel(picked) : choice === 'bilinmiyor' ? `${scenarios.length} senaryo${scenarios[0]?.source ? ` · ${distributionLabel(scenarios[0]).split(' · ').slice(1).join(' · ')}` : ''}` : null
    start(async () => {
      const r = await saveExamPlanAction({
        examId: exam?.id ?? null,
        studentId: data.studentId,
        scopeId,
        name,
        examDate: date,
        topicIds: [...topics],
        themeIds: [...themes],
        term: theSlot?.term ?? null,
        examNo: theSlot?.examNo ?? null,
        makeupOf: type === 'mazeret' && makeupOf ? makeupOf : null,
        distributionId: choice === 'kayitli' ? (exam?.distributionId ?? null) : (picked?.id ?? null),
        rowsMode: mode,
        rowsSource: rows.length ? source : null,
        rows,
      })
      if (r.error) return void toast.error(r.error)
      toast.success(exam ? 'Sınav güncellendi.' : 'Sınav eklendi.')
      onDone()
    })
  }

  const chip = (c: Choice, label: string, title?: string) => (
    <button key={c} type="button" title={title} aria-pressed={choice === c} onClick={() => choose(c)}
      className={cn('min-h-8 min-w-8 rounded-md border px-2.5 text-sm transition-colors', choice === c ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted')}>
      {label}
    </button>
  )
  const shown = rows.map((r, i) => ({ r, i })).filter(x => !isThemeRow(x.r))
  const total = totalQuestions(rows)
  const activeSource = picked ? distributionLabel(picked) : choice === 'kayitli' ? exam?.rowsSource : choice === 'bilinmiyor' && scenarios[0] ? distributionLabel(scenarios[0]).split(' · ').slice(1).join(' · ') : null
  const makeupOptions = data.exams.filter(e => e.scopeId === scopeId && e.id !== exam?.id)

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="exam-scope">Ders</Label>
          <NativeSelect id="exam-scope" value={scopeId} onChange={e => { setScopeId(e.target.value); setMakeupOf(''); setTopics(null); setThemes(null); setCourse(null); resetFor() }}>
            {data.scopes.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="exam-slot">Yazılı</Label>
          <NativeSelect id="exam-slot" value={type} onChange={e => { setType(e.target.value); setMakeupOf(''); if (!exam) setName(null); resetFor() }}>
            {STANDARD_SLOTS.map(s => <option key={slotKey(s)} value={slotKey(s)}>{slotLabel(s)}</option>)}
            <option value="mazeret">Mazeret sınavı</option>
            <option value="ek">Ek sınav</option>
          </NativeSelect>
        </div>
        {type === 'mazeret' && (
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="exam-makeup">Hangi yazılının yerine</Label>
            <NativeSelect id="exam-makeup" value={makeupOf} onChange={e => { setMakeupOf(e.target.value); resetFor() }}>
              <option value="">Seçin</option>
              {makeupOptions.map(e => <option key={e.id} value={e.id}>{e.label}</option>)}
            </NativeSelect>
            {makeupOptions.length === 0 && <p className="text-xs text-muted-foreground">Bu derste kayıtlı yazılı yok; önce asıl yazılıyı tarihiyle ekleyin.</p>}
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="exam-name">Sınav adı</Label>
          <Input id="exam-name" value={name} maxLength={120} onChange={e => setName(e.target.value)} placeholder="ör. 1. Dönem 1. Yazılı" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="exam-date">Tarih</Label>
          <Input id="exam-date" type="date" value={date} onChange={e => setDate(e.target.value)} />
          {officialDate && officialDate === date && <p className="text-xs text-muted-foreground">MEB takviminden; okulunuz farklıysa değiştirin.</p>}
        </div>
      </div>

      <section className="space-y-3" aria-label="Konu dağılımı">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <p className="text-sm font-medium">{total > 0 ? 'Bu sınavda ne çıkacak?' : 'Bu sınavda ne çıkabilir?'}</p>
          {(total > 0 || activeSource) && (
            <p className="text-right text-xs text-muted-foreground">
              {total > 0 && <b className="mr-2 text-lg tabular-nums text-foreground">{total} soru</b>}
              {activeSource}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Dağılım">
          {exam && exam.rows.length > 0 && chip('kayitli', 'Kayıtlı hâli')}
          {scenarios.length > 0 && <span className="text-sm text-muted-foreground">Senaryo:</span>}
          {scenarios.map(d => chip(`d:${d.id}`, String(d.scenarioNo), distributionLabel(d)))}
          {others.map(d => chip(`d:${d.id}`, d.kind === 'ulke_geneli' ? 'Ülke geneli' : d.name, distributionLabel(d)))}
          {scenarios.length > 1 && chip('bilinmiyor', 'Bilinmiyor')}
          {chip('elle', 'Kendim gireceğim')}
          {chip('yok', 'Müfredata göre')}
        </div>

        {choice !== 'yok' && (
          <div className="rounded-md border">
            <ul className="divide-y">
              {shown.map(({ r, i }) => (
                <li key={i} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                  <span className="min-w-0 flex-1">{r.label}</span>
                  {r.scenarioTotal !== null && r.questions === null ? (
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{hitsText(r.scenarioHits ?? 0, r.scenarioTotal)}</span>
                  ) : (
                    <Input
                      type="number" min={0} max={200} aria-label={`${r.label} soru sayısı`} className="h-8 w-16 text-right tabular-nums"
                      value={r.questions ?? ''} onChange={e => edit(i, { questions: e.target.value === '' ? null : Math.max(0, Math.min(200, Math.trunc(Number(e.target.value)))) })}
                    />
                  )}
                  <Button size="xs" variant="ghost" aria-label={`${r.label} konusunu çıkar`} onClick={() => removeRow(r)}><X className="size-3" /></Button>
                </li>
              ))}
              {shown.length === 0 && <li className="px-3 py-3 text-xs text-muted-foreground">Henüz konu yok; aşağıdan ekleyin.</li>}
            </ul>
            <div className="border-t p-2">
              <RowPicker key={scopeId} options={rowOptions} onAdd={row => setRows([...rows, { ...row, outcomeCode: null, questions: null, scenarioHits: null, scenarioTotal: null }])} />
            </div>
          </div>
        )}
        {choice === 'bilinmiyor' && <p className="text-xs text-muted-foreground">Soru sayısı tahmin edilmez. Okul senaryoyu söyleyince buradan seçin; yapılan çalışma değişmez.</p>}

        {choice === 'yok' && (
          <>
            {courses.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">Müfredattaki temalar; soru sayısı yerine MEB&apos;in ayırdığı ders saati yazar.</p>
                <ThemePicker courses={courses} courseId={courseId} onCourse={id => { setCourse(id); setThemes(new Set()) }} selected={themes}
                  onToggle={id => { const next = new Set(themes); if (!next.delete(id)) next.add(id); setThemes(next) }} />
              </div>
            )}
          </>
        )}
        {scope && scope.items.length > 0 && (
          <details className="rounded-md border" open={choice === 'yok' && !course}>
            <summary className="cursor-pointer px-3 py-2 text-sm">Müfredat planınızdaki konular <span className="text-muted-foreground">· {topics.size} seçili</span></summary>
            {!date ? <p className="border-t px-3 py-2 text-xs text-muted-foreground">Önerinin gelmesi için sınav tarihini seçin.</p> : (
              <ul className="divide-y border-t">
                {suggestion.map(s => (
                  <li key={s.topicId}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm">
                      <input type="checkbox" className="size-4 accent-primary" checked={topics.has(s.topicId)} onChange={() => { const next = new Set(topics); if (!next.delete(s.topicId)) next.add(s.topicId); setTopics(next) }} />
                      <span className="flex-1">{s.name}</span>
                      <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">{formatDayMonthTr(s.startDate)}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </details>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-2 border-t pt-4">
        {exam && (confirming ? (
          <>
            <span className="text-xs text-muted-foreground">Sınav, sonucu ve soru dökümü silinsin mi?</span>
            <Button size="sm" variant="destructive" disabled={pending} onClick={() => start(async () => {
              const r = await deleteExamAction(data.studentId, exam.id)
              if (r.error) return void toast.error(r.error)
              toast.success('Sınav silindi.')
              onDone()
            })}>Sil</Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Vazgeç</Button>
          </>
        ) : (
          <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={() => setConfirming(true)}><Trash2 className="size-3.5" /> Sınavı sil</Button>
        ))}
        <Button className="ml-auto" disabled={pending || !name.trim() || !date || !scopeId || (type === 'mazeret' && !makeupOf)} onClick={save}>
          {pending ? <Loader2 className="animate-spin" /> : exam ? null : <Plus />}
          Kaydet
        </Button>
      </div>
    </div>
  )
}
