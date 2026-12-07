'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ClipboardPaste, Loader2, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect } from '@/components/ui/native-select'
import { LEVEL_EXAMS, SUBJECTS } from '@iz/shared/book-taxonomy'
import type { CurriculumCourse } from '@iz/shared/curriculum-catalog'
import { parseTymmPaste, type TymmPasteResult } from '@iz/shared/tymm-paste'
import { saveCurriculumCourseAction, type CourseDraft } from './actions'

// Resmî müfredat düzenleyici (186). Değişiklikler önce bu ekranda birikir;
// "Kaydet" gerekçeyle tek seferde gönderir. Yapıştırma da yalnız taslağı
// günceller, kaydetmez.

type Draft = CourseDraft

const NEW = '__yeni'

function toDraft(c: CurriculumCourse): Draft {
  return {
    id: c.id,
    levelExam: c.levelExam,
    subject: c.subject,
    codePrefix: c.codePrefix,
    grade: c.grade,
    name: c.name,
    themes: c.themes.map(t => ({
      ord: t.ord,
      name: t.name,
      hours: t.hours,
      outcomes: t.outcomes.map(o => ({ code: o.code, ord: o.ord, text: o.text ?? '', processItems: o.processItems })),
    })),
  }
}

const emptyDraft = (): Draft => ({ levelExam: '10. Sınıf', subject: 'Matematik', codePrefix: 'MAT', grade: 10, name: '', themes: [] })

/** "a) …" satırları ↔ süreç bileşenleri */
const itemsToText = (items: { key: string; text: string }[]) => items.map(i => `${i.key}) ${i.text}`).join('\n')
function textToItems(text: string): { key: string; text: string }[] {
  return text
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)
    .map((l, i) => {
      const m = /^([a-zçğıöşü])\s*[).]\s*(.+)$/i.exec(l)
      return m ? { key: m[1].toLocaleLowerCase('tr'), text: m[2] } : { key: String.fromCharCode(97 + i), text: l }
    })
}

/** Yapıştırılanı taslağa katar; yeni/değişen sayısını döner. */
function mergePaste(d: Draft, r: TymmPasteResult): { draft: Draft; added: number; changed: number } {
  let added = 0
  let changed = 0
  const themes = d.themes.map(t => ({ ...t, outcomes: [...t.outcomes] }))
  for (const pt of r.themes) {
    const t = themes.find(x => x.ord === pt.ord)
    if (!t) {
      themes.push({ ord: pt.ord, name: pt.name, hours: pt.hours, outcomes: [] })
      added++
    } else if (t.name !== pt.name || (pt.hours !== null && t.hours !== pt.hours)) {
      t.name = pt.name
      t.hours = pt.hours ?? t.hours
      changed++
    }
  }
  for (const po of r.outcomes) {
    const t = themes.find(x => x.ord === po.themeOrd)
    if (!t) continue
    const o = t.outcomes.find(x => x.code === po.code)
    if (!o) {
      t.outcomes.push({ code: po.code, ord: po.ord, text: po.text, processItems: po.processItems })
      added++
    } else if ((po.text && o.text !== po.text) || (po.processItems.length && itemsToText(o.processItems) !== itemsToText(po.processItems))) {
      if (po.text) o.text = po.text
      if (po.processItems.length) o.processItems = po.processItems
      changed++
    }
  }
  themes.sort((a, b) => a.ord - b.ord)
  for (const t of themes) t.outcomes.sort((a, b) => a.ord - b.ord)
  return { draft: { ...d, themes }, added, changed }
}

export function CurriculumEditor({ courses }: { courses: CurriculumCourse[] }) {
  const router = useRouter()
  const [selected, setSelected] = useState(courses[0]?.id ?? NEW)
  const original = courses.find(c => c.id === selected)
  const [draft, setDraft] = useState<Draft>(() => (original ? toDraft(original) : emptyDraft()))
  const [paste, setPaste] = useState('')
  const [preview, setPreview] = useState<{ result: TymmPasteResult; added: number; changed: number; next: Draft } | null>(null)
  const [reason, setReason] = useState('')
  const [pending, start] = useTransition()

  const totalHours = useMemo(() => draft.themes.reduce((s, t) => s + (t.hours ?? 0), 0), [draft.themes])
  const missingText = draft.themes.reduce((s, t) => s + t.outcomes.filter(o => !o.text.trim()).length, 0)

  function pick(id: string) {
    setSelected(id)
    const c = courses.find(x => x.id === id)
    setDraft(c ? toDraft(c) : emptyDraft())
    setPreview(null)
  }

  const setTheme = (i: number, patch: Partial<Draft['themes'][number]>) =>
    setDraft(d => ({ ...d, themes: d.themes.map((t, j) => (j === i ? { ...t, ...patch } : t)) }))
  const setOutcome = (ti: number, oi: number, patch: Partial<Draft['themes'][number]['outcomes'][number]>) =>
    setDraft(d => ({
      ...d,
      themes: d.themes.map((t, j) => (j === ti ? { ...t, outcomes: t.outcomes.map((o, k) => (k === oi ? { ...o, ...patch } : o)) } : t)),
    }))

  function readPaste() {
    const result = parseTymmPaste(paste, { codePrefix: draft.codePrefix, grade: draft.grade })
    const merged = mergePaste(draft, result)
    setPreview({ result, added: merged.added, changed: merged.changed, next: merged.draft })
  }

  function save() {
    start(async () => {
      const res = await saveCurriculumCourseAction(draft, reason)
      if (res.error) toast.error(res.error)
      else {
        toast.success('Müfredat kaydedildi.')
        setReason('')
        if (res.id) setSelected(res.id)
        router.refresh()
      }
    })
  }

  return (
    <div className="space-y-6">
      <section className="space-y-4 rounded-lg border bg-card p-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1 space-y-1">
            <Label htmlFor="course">Ders</Label>
            <NativeSelect id="course" value={selected} onChange={e => pick(e.target.value)}>
              {courses.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value={NEW}>+ Yeni ders</option>
            </NativeSelect>
          </div>
          <p className="text-sm text-muted-foreground">
            {draft.themes.length} tema · {totalHours} ders saati ·{' '}
            {draft.themes.reduce((s, t) => s + t.outcomes.length, 0)} çıktı
            {missingText > 0 && ` · ${missingText} çıktının metni bekleniyor`}
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-5">
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="cname">Ad</Label>
            <Input id="cname" value={draft.name} onChange={e => setDraft(d => ({ ...d, name: e.target.value }))} placeholder="10. Sınıf Matematik" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="clevel">Düzey</Label>
            <NativeSelect id="clevel" value={draft.levelExam} onChange={e => setDraft(d => ({ ...d, levelExam: e.target.value }))}>
              {LEVEL_EXAMS.map(l => (
                <option key={l}>{l}</option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-1">
            <Label htmlFor="csubject">Branş</Label>
            <NativeSelect id="csubject" value={draft.subject} onChange={e => setDraft(d => ({ ...d, subject: e.target.value }))}>
              {SUBJECTS.map(s => (
                <option key={s}>{s}</option>
              ))}
            </NativeSelect>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="cprefix">Kod</Label>
              <Input id="cprefix" value={draft.codePrefix} onChange={e => setDraft(d => ({ ...d, codePrefix: e.target.value.toLocaleUpperCase('tr') }))} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cgrade">Sınıf</Label>
              <Input id="cgrade" inputMode="numeric" value={String(draft.grade)} onChange={e => setDraft(d => ({ ...d, grade: Number(e.target.value) || 0 }))} />
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-3 rounded-lg border bg-card p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <ClipboardPaste className="size-4" aria-hidden />
          TYMM’den yapıştır
        </h2>
        <p className="text-xs text-muted-foreground">
          tymm.meb.gov.tr’deki tema listesini ve “Öğrenme Çıktıları ve Süreç Bileşenleri” tablosunu kopyalayıp yapıştırın.
          Taslak güncellenir; kaydetmek için aşağıdan gerekçe girin.
        </p>
        <Textarea rows={5} value={paste} onChange={e => setPaste(e.target.value)} aria-label="TYMM metni" />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" disabled={!paste.trim()} onClick={readPaste}>
            Oku
          </Button>
          {preview && (
            <>
              <span className="text-sm text-muted-foreground">
                {preview.added} yeni · {preview.changed} değişen · {preview.result.errors.length} okunmayan satır
              </span>
              <Button
                type="button"
                size="sm"
                disabled={preview.added + preview.changed === 0}
                onClick={() => {
                  setDraft(preview.next)
                  setPreview(null)
                  setPaste('')
                }}
              >
                Taslağa ekle
              </Button>
            </>
          )}
        </div>
        {preview && preview.result.errors.length > 0 && (
          <ul className="space-y-1 text-xs text-destructive-foreground">
            {preview.result.errors.map((e, i) => (
              <li key={i}>
                {e.line > 0 ? `${e.line}. satır: ` : ''}
                {e.error} <span className="text-muted-foreground">({e.raw.slice(0, 80)})</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {draft.themes.map((t, ti) => (
        <section key={ti} className="space-y-3 rounded-lg border bg-card p-5">
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-16 space-y-1">
              <Label htmlFor={`tord-${ti}`} className="text-xs">Sıra</Label>
              <Input id={`tord-${ti}`} inputMode="numeric" value={String(t.ord)} onChange={e => setTheme(ti, { ord: Number(e.target.value) || 0 })} />
            </div>
            <div className="min-w-48 flex-1 space-y-1">
              <Label htmlFor={`tname-${ti}`} className="text-xs">Tema</Label>
              <Input id={`tname-${ti}`} value={t.name} onChange={e => setTheme(ti, { name: e.target.value })} />
            </div>
            <div className="w-24 space-y-1">
              <Label htmlFor={`thours-${ti}`} className="text-xs">Ders saati</Label>
              <Input
                id={`thours-${ti}`}
                inputMode="numeric"
                value={t.hours === null ? '' : String(t.hours)}
                onChange={e => setTheme(ti, { hours: e.target.value ? Number(e.target.value) : null })}
              />
            </div>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={`${t.ord}. temayı kaldır`}
              onClick={() => setDraft(d => ({ ...d, themes: d.themes.filter((_, j) => j !== ti) }))}
            >
              <Trash2 />
            </Button>
          </div>

          <div className="space-y-3 border-l pl-4">
            {t.outcomes.map((o, oi) => (
              <div key={oi} className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    aria-label="Çıktı kodu"
                    className="w-36 font-mono text-xs"
                    value={o.code}
                    onChange={e => setOutcome(ti, oi, { code: e.target.value.toLocaleUpperCase('tr'), ord: Number(e.target.value.split('.').pop()) || o.ord })}
                  />
                  {!o.text.trim() && <span className="text-xs text-warning-foreground">Metin bekleniyor</span>}
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    className="ml-auto"
                    aria-label={`${o.code} çıktısını kaldır`}
                    onClick={() => setTheme(ti, { outcomes: t.outcomes.filter((_, k) => k !== oi) })}
                  >
                    <Trash2 />
                  </Button>
                </div>
                <Textarea aria-label={`${o.code} metni`} rows={2} value={o.text} onChange={e => setOutcome(ti, oi, { text: e.target.value })} />
                <Textarea
                  aria-label={`${o.code} süreç bileşenleri`}
                  rows={Math.max(2, o.processItems.length)}
                  placeholder="a) … (her satır bir süreç bileşeni)"
                  value={itemsToText(o.processItems)}
                  onChange={e => setOutcome(ti, oi, { processItems: textToItems(e.target.value) })}
                  className="text-xs"
                />
              </div>
            ))}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                const ord = (t.outcomes[t.outcomes.length - 1]?.ord ?? 0) + 1
                setTheme(ti, { outcomes: [...t.outcomes, { code: `${draft.codePrefix}.${draft.grade}.${t.ord}.${ord}`, ord, text: '', processItems: [] }] })
              }}
            >
              <Plus />
              Çıktı ekle
            </Button>
          </div>
        </section>
      ))}

      <Button
        type="button"
        variant="outline"
        onClick={() => {
          const ord = (draft.themes[draft.themes.length - 1]?.ord ?? 0) + 1
          setDraft(d => ({ ...d, themes: [...d.themes, { ord, name: '', hours: null, outcomes: [] }] }))
        }}
      >
        <Plus />
        Tema ekle
      </Button>

      <section className="space-y-3 rounded-lg border bg-card p-5">
        <Label htmlFor="creason">Gerekçe (Yönetim Kaydı’na yazılır, en az 10 karakter)</Label>
        <Textarea id="creason" rows={2} value={reason} onChange={e => setReason(e.target.value)} />
        <Button type="button" disabled={pending || reason.trim().length < 10 || !draft.name.trim()} onClick={save}>
          {pending && <Loader2 className="animate-spin" />}
          Müfredatı kaydet
        </Button>
      </section>
    </div>
  )
}
