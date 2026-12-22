'use client'

import { useMemo, useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Loader2, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { formatDateTr } from '@/lib/format'
import { suggestScope } from '@iz/shared/loaders/student-exams'
import type { CurriculumCourse } from '@iz/shared/curriculum-catalog'
import { createExamAction } from './actions'
import { ThemePicker, guessCourse } from './theme-picker'

// SINAV EKLE (Revize 3.0 · Ekran 1): ders, ad, tarih zorunlu. Kapsam
// öğrencinin bu dersteki müfredatından önerilir; öğretmen çıkarır ya da
// ekler. Tarih, "sınava kadar" ile "sınavdan sonra"yı ayıran çizgi.

export type ScopeCandidate = { id: string; name: string; items: { topicId: string; name: string; startDate: string; endDate: string }[] }

const short = (d: string) => formatDateTr(d).replace(/ \d{4}$/, '')

export function AddExamDialog({
  studentId,
  scopes,
  courses = [],
  scopeCourse = {},
  topicThemes = {},
}: {
  studentId: string
  scopes: ScopeCandidate[]
  /** Resmî müfredat (186); boşsa tema bölümü çizilmez. */
  courses?: CurriculumCourse[]
  /** Kapsam → bağlı resmî ders (188). */
  scopeCourse?: Record<string, string>
  /** Konu → bağlı olduğu temalar (188). */
  topicThemes?: Record<string, string[]>
}) {
  const [open, setOpen] = useState(false)
  const [pending, start] = useTransition()
  const [scopeId, setScopeId] = useState(scopes[0]?.id ?? '')
  const [name, setName] = useState('')
  const [date, setDate] = useState('')
  const [picked, setPicked] = useState<Set<string> | null>(null)
  const courseFor = (sid: string) => scopeCourse[sid] ?? guessCourse(courses, scopes.find(x => x.id === sid)?.name ?? '')
  const [courseId, setCourseId] = useState(() => courseFor(scopes[0]?.id ?? ''))
  // Temalar elle değiştirilene kadar işaretli konuların bağlarından gelir.
  const [pickedThemes, setPickedThemes] = useState<Set<string> | null>(null)
  const scope = scopes.find(s => s.id === scopeId)
  const suggestion = useMemo(() => (scope && date ? suggestScope(scope.items, date) : []), [scope, date])
  const selected = picked ?? new Set(suggestion.filter(s => s.suggested).map(s => s.topicId))

  const courseThemeIds = new Set(courses.find(c => c.id === courseId)?.themes.map(t => t.id) ?? [])
  const themes =
    pickedThemes ?? new Set([...selected].flatMap(topicId => topicThemes[topicId] ?? []).filter(id => courseThemeIds.has(id)))
  const setThemes = (update: (prev: Set<string>) => Set<string>) => setPickedThemes(update(themes))

  const toggle = (id: string) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setPicked(next)
  }

  function save() {
    start(async () => {
      const r = await createExamAction({ studentId, scopeId, name, examDate: date, topicIds: [...selected], themeIds: [...themes] })
      if (r.error) return void toast.error(r.error)
      toast.success('Sınav eklendi.')
      setOpen(false)
      setName('')
      setDate('')
      setPicked(null)
      setPickedThemes(null)
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button size="sm" disabled={scopes.length === 0}>
            <Plus /> Sınav ekle
          </Button>
        }
      />
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Sınav ekle</DialogTitle>
        </DialogHeader>
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="exam-scope">Ders</Label>
              <NativeSelect
                id="exam-scope"
                value={scopeId}
                onChange={e => {
                  setScopeId(e.target.value)
                  setPicked(null)
                  setCourseId(courseFor(e.target.value))
                  setPickedThemes(null)
                }}
              >
                {scopes.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exam-date">Tarih</Label>
              <Input
                id="exam-date"
                type="date"
                value={date}
                onChange={e => {
                  setDate(e.target.value)
                  setPicked(null)
                }}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="exam-name">Sınav adı</Label>
            <Input id="exam-name" value={name} maxLength={120} onChange={e => setName(e.target.value)} placeholder="ör. 1. Dönem 1. Ortak Yazılı" />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Kapsam · müfredattan öneri</p>
            {!date ? (
              <p className="text-xs text-muted-foreground">Önerinin gelmesi için sınav tarihini seçin.</p>
            ) : suggestion.length === 0 ? (
              <p className="text-xs text-muted-foreground">Bu derste öğrencinin müfredat planı yok.</p>
            ) : (
              <ul className="divide-y rounded-md border">
                {suggestion.map(s => (
                  <li key={s.topicId}>
                    <label className="grid cursor-pointer grid-cols-[16px_minmax(0,1fr)_auto] items-start gap-x-3 px-3 py-2.5 text-sm">
                      <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={selected.has(s.topicId)} onChange={() => toggle(s.topicId)} />
                      <span className="leading-5">{s.name}</span>
                      <span className="whitespace-nowrap pt-0.5 text-xs tabular-nums text-muted-foreground">
                        {short(s.startDate)} – {short(s.endDate)}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {courses.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Resmî müfredat · sınavın temaları (isteğe bağlı)</p>
              <p className="text-xs text-muted-foreground">
                Seçerseniz sonuç tema ve öğrenme çıktısı düzeyinde okunur; kitap sayfaları resmî eşlemeden sayılır.
              </p>
              <ThemePicker
                courses={courses}
                courseId={courseId}
                onCourse={id => {
                  setCourseId(id)
                  setPickedThemes(new Set())
                }}
                selected={themes}
                onToggle={id =>
                  setThemes(prev => {
                    const next = new Set(prev)
                    if (next.has(id)) next.delete(id)
                    else next.add(id)
                    return next
                  })
                }
              />
            </div>
          )}
          <div className="flex justify-end border-t pt-4">
            <Button disabled={pending || !name.trim() || !date || !scopeId} onClick={save}>
              {pending && <Loader2 className="animate-spin" />}
              Kaydet
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
