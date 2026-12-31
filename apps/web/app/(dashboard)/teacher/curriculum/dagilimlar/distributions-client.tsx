'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Loader2, Plus, X } from 'lucide-react'
import { RowPicker, type RowOption } from '@/components/exams/row-picker'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { formatDateTr } from '@/lib/format'
import type { CurriculumCourse } from '@iz/shared/curriculum-catalog'
import { DISTRIBUTION_KIND_LABEL, sourceLabel, totalQuestions, type ExamDistribution } from '@iz/shared/exam-distribution'
import { sameSubject, slotKey, slotLabel, STANDARD_SLOTS } from '@iz/shared/exam-slots'
import { saveDistributionAction, setDistributionActiveAction } from './actions'

interface Props {
  distributions: ExamDistribution[]
  courses: CurriculumCourse[]
  scopes: { name: string; topics: { id: string; name: string }[] }[]
  currentYear: string
}

export function DistributionsClient({ distributions, courses, scopes, currentYear }: Props) {
  const years = [...new Set([currentYear, ...distributions.map(d => d.schoolYear)])].sort().reverse()
  const [year, setYear] = useState(currentYear)
  const [grade, setGrade] = useState('')
  const [archived, setArchived] = useState(false)
  const grades = [...new Set(distributions.map(d => d.grade).filter((g): g is number => g !== null))].sort((a, b) => a - b)
  const shown = distributions.filter(d => d.schoolYear === year && d.active !== archived && (!grade || d.grade === Number(grade)))
  const groups = new Map<string, ExamDistribution[]>()
  for (const d of shown) {
    const key = [d.grade ? `${d.grade}. Sınıf ${d.subject}` : d.subject, d.term && d.examNo ? slotLabel({ term: d.term as 1 | 2, examNo: d.examNo }) : 'Yazılı belirtilmemiş'].join(' · ')
    groups.set(key, [...(groups.get(key) ?? []), d])
  }
  const editor = (d: ExamDistribution | undefined, trigger: React.ReactElement) => (
    <DistributionDialog initial={d} courses={courses} scopes={scopes} currentYear={year} trigger={trigger} />
  )
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="dist-year">Eğitim yılı</Label>
          <NativeSelect id="dist-year" value={year} onChange={e => setYear(e.target.value)}>{years.map(y => <option key={y}>{y}</option>)}</NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="dist-grade">Sınıf</Label>
          <NativeSelect id="dist-grade" value={grade} onChange={e => setGrade(e.target.value)}>
            <option value="">Hepsi</option>
            {grades.map(g => <option key={g} value={g}>{g}. sınıf</option>)}
          </NativeSelect>
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" className="size-4 accent-primary" checked={archived} onChange={e => setArchived(e.target.checked)} /> Arşiv
        </label>
        <div className="ml-auto">{editor(undefined, <Button size="sm"><Plus /> Dağılım ekle</Button>)}</div>
      </div>
      {groups.size === 0 && (
        <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          {archived ? 'Bu yılın arşivinde dağılım yok.' : 'Bu yıl için dağılım yok. Okulunuzun verdiği konu ve soru sayılarını ekleyebilirsiniz.'}
        </p>
      )}
      {[...groups].map(([title, list]) => (
        <section key={title} aria-label={title} className="rounded-lg border bg-card">
          <h2 className="border-b px-4 py-2.5 text-sm font-semibold">{title}</h2>
          <ul className="divide-y">
            {list.map(d => (
              <li key={d.id}>
                <details>
                  <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-4 py-2.5 text-sm">
                    <span className="font-medium">{d.scenarioNo ? `Senaryo ${d.scenarioNo}` : d.name}</span>
                    <Badge variant="neutral">{DISTRIBUTION_KIND_LABEL[d.kind]}</Badge>
                    <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                      {[`${totalQuestions(d.rows)} soru`, d.examDate && formatDateTr(d.examDate), sourceLabel(d)].filter(Boolean).join(' · ')}
                    </span>
                  </summary>
                  <div className="space-y-2 px-4 pb-3">
                    <ul className="divide-y rounded-md border text-sm">
                      {d.rows.map((r, i) => <li key={i} className="flex justify-between gap-3 px-3 py-1.5"><span>{r.label}</span><b className="tabular-nums">{r.questions}</b></li>)}
                    </ul>
                    {d.workspaceId ? (
                      <div className="flex gap-2">
                        {editor(d, <Button size="xs" variant="outline">Düzenle</Button>)}
                        <ArchiveButton d={d} />
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">İz tarafından eklendi. Sayıları sınavı eklerken o öğrenci için değiştirebilirsiniz.</p>
                    )}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function ArchiveButton({ d }: { d: ExamDistribution }) {
  const [pending, start] = useTransition()
  return (
    <Button size="xs" variant="ghost" disabled={pending} onClick={() => start(async () => {
      const r = await setDistributionActiveAction(d.id, !d.active)
      if (r.error) return void toast.error(r.error)
      toast.success(d.active ? 'Arşive alındı.' : 'Arşivden çıkarıldı.')
    })}>{d.active ? 'Arşive al' : 'Arşivden çıkar'}</Button>
  )
}

function DistributionDialog({ trigger, ...form }: { trigger: React.ReactElement; initial?: ExamDistribution; courses: CurriculumCourse[]; scopes: Props['scopes']; currentYear: string }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{form.initial ? 'Dağılımı düzenle' : 'Dağılım ekle'}</DialogTitle></DialogHeader>
        <DistributionForm {...form} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}

type FormRow = { label: string; themeId: string | null; outcomeId: string | null; topicId: string | null; questions: number | null }

function DistributionForm({ initial, courses, scopes, currentYear, onDone }: { initial?: ExamDistribution; courses: CurriculumCourse[]; scopes: Props['scopes']; currentYear: string; onDone: () => void }) {
  const [pending, start] = useTransition()
  const [name, setName] = useState(initial?.name ?? '')
  const [kind, setKind] = useState<'okul' | 'ogretmen'>(initial?.kind === 'ogretmen' ? 'ogretmen' : 'okul')
  const [year, setYear] = useState(initial?.schoolYear ?? currentYear)
  const [grade, setGrade] = useState(String(initial?.grade ?? '11'))
  const [subject, setSubject] = useState(initial?.subject ?? 'Matematik')
  const [slot, setSlot] = useState(initial ? (initial.term && initial.examNo ? `${initial.term}-${initial.examNo}` : '') : '1-1')
  const [date, setDate] = useState(initial?.examDate ?? '')
  const [source, setSource] = useState(initial?.source ?? '')
  const [rows, setRows] = useState<FormRow[]>(initial?.rows.map(r => ({ label: r.label, themeId: r.themeId, outcomeId: r.outcomeId, topicId: r.topicId, questions: r.questions })) ?? [])

  const course = courses.find(c => c.grade === Number(grade) && sameSubject(c.subject, subject))
  const start4 = Number(currentYear.slice(0, 4))
  const years = [...new Set([year, ...[1, 0, -1, -2, -3].map(d => `${start4 + d}-${start4 + d + 1}`)])]
  const options: RowOption[] = [
    ...(course?.themes.flatMap(t => [
      { key: `t:${t.id}`, group: t.name, label: `${t.name} (tema geneli)`, row: { label: t.name, themeId: t.id, outcomeId: null, topicId: null } },
      ...t.outcomes.map(o => ({ key: `o:${o.id}`, group: t.name, label: o.text ?? o.code, row: { label: (o.text ?? o.code).slice(0, 300), themeId: t.id, outcomeId: o.id, topicId: null } })),
    ]) ?? []),
    ...scopes
      .filter(s => s.name.startsWith(`${grade}.`) && s.name.toLocaleLowerCase('tr').includes(subject.trim().toLocaleLowerCase('tr')))
      .flatMap(s => s.topics.map(t => ({ key: `k:${t.id}`, group: `Konularınız · ${s.name}`, label: t.name, row: { label: t.name, themeId: null, outcomeId: null, topicId: t.id } }))),
  ]
  const total = totalQuestions(rows)
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="df-name">Ad</Label><Input id="df-name" value={name} maxLength={160} onChange={e => setName(e.target.value)} placeholder="ör. Okulun 1. yazılı dağılımı" /></div>
        <div className="space-y-1.5">
          <Label htmlFor="df-kind">Tür</Label>
          <NativeSelect id="df-kind" value={kind} onChange={e => setKind(e.target.value as 'okul' | 'ogretmen')}>
            <option value="okul">{DISTRIBUTION_KIND_LABEL.okul}</option>
            <option value="ogretmen">{DISTRIBUTION_KIND_LABEL.ogretmen}</option>
          </NativeSelect>
        </div>
        <div className="space-y-1.5"><Label htmlFor="df-year">Eğitim yılı</Label><NativeSelect id="df-year" value={year} onChange={e => setYear(e.target.value)}>{years.map(y => <option key={y}>{y}</option>)}</NativeSelect></div>
        <div className="space-y-1.5"><Label htmlFor="df-grade">Sınıf</Label><NativeSelect id="df-grade" value={grade} onChange={e => setGrade(e.target.value)}>{Array.from({ length: 12 }, (_, i) => i + 1).map(g => <option key={g} value={g}>{g}. sınıf</option>)}</NativeSelect></div>
        <div className="space-y-1.5"><Label htmlFor="df-subject">Ders</Label><Input id="df-subject" value={subject} maxLength={80} onChange={e => setSubject(e.target.value)} /></div>
        <div className="space-y-1.5">
          <Label htmlFor="df-slot">Yazılı</Label>
          <NativeSelect id="df-slot" value={slot} onChange={e => setSlot(e.target.value)}>
            {STANDARD_SLOTS.map(s => <option key={slotKey(s)} value={slotKey(s)}>{slotLabel(s)}</option>)}
            <option value="">Belirtilmemiş (hepsinde görünür)</option>
          </NativeSelect>
        </div>
        <div className="space-y-1.5"><Label htmlFor="df-date">Sınav tarihi (isteğe bağlı)</Label><Input id="df-date" type="date" value={date} onChange={e => setDate(e.target.value)} /></div>
        <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="df-source">Kaynak (isteğe bağlı)</Label><Input id="df-source" value={source} maxLength={200} onChange={e => setSource(e.target.value)} placeholder="ör. Okulun duyurusu" /></div>
      </div>
      <div className="rounded-md border">
        <p className="flex justify-between border-b px-3 py-2 text-sm font-medium"><span>Konular</span><span className="tabular-nums">{total} soru</span></p>
        <ul className="divide-y">
          {rows.map((r, i) => (
            <li key={i} className="flex items-center gap-2 px-3 py-1.5 text-sm">
              <span className="min-w-0 flex-1">{r.label}</span>
              <Input type="number" min={0} max={200} aria-label={`${r.label} soru sayısı`} className="h-8 w-16 text-right tabular-nums" value={r.questions ?? ''}
                onChange={e => setRows(rows.map((x, k) => (k === i ? { ...x, questions: e.target.value === '' ? null : Math.max(0, Math.min(200, Math.trunc(Number(e.target.value)))) } : x)))} />
              <Button size="xs" variant="ghost" aria-label={`${r.label} konusunu çıkar`} onClick={() => setRows(rows.filter((_, k) => k !== i))}><X className="size-3" /></Button>
            </li>
          ))}
        </ul>
        <div className="border-t p-2"><RowPicker key={`${grade}-${subject}`} options={options} onAdd={r => setRows([...rows, { ...r, questions: null }])} /></div>
      </div>
      <div className="flex justify-end border-t pt-4">
        <Button disabled={pending || !name.trim() || rows.length === 0} onClick={() => start(async () => {
          const [term, no] = slot ? slot.split('-').map(Number) : [null, null]
          const r = await saveDistributionAction({
            id: initial?.id ?? null, name, kind, schoolYear: year, grade: Number(grade), subject, term: term as 1 | 2 | null, examNo: no,
            examDate: date || null, source: source || null, sourceDate: initial?.sourceDate ?? null, rows: rows as never,
          })
          if (r.error) return void toast.error(r.error)
          toast.success('Dağılım kaydedildi.')
          onDone()
        })}>{pending && <Loader2 className="animate-spin" />} Kaydet</Button>
      </div>
    </div>
  )
}
