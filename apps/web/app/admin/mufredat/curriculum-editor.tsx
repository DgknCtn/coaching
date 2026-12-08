'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, ClipboardPaste, Link2, Loader2, Plus, RotateCcw, Settings2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect } from '@/components/ui/native-select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { LEVEL_EXAMS, SUBJECTS } from '@iz/shared/book-taxonomy'
import type { CurriculumCourse } from '@iz/shared/curriculum-catalog'
import { parseTymmPaste, type TymmPasteResult } from '@iz/shared/tymm-paste'
import { importTymmAction, saveCurriculumCourseAction, type CourseDraft } from './actions'

// Resmî müfredat düzenleyici (186). Değişiklikler önce bu ekranda birikir;
// alttaki çubuk gerekçeyle tek seferde kaydeder. TYMM bağlantısı da
// yapıştırma da yalnız ÖNİZLEME üretir: "Taslağa uygula" denmeden taslak
// değişmez, kaydedilmeden katalog değişmez.

type Draft = CourseDraft
type Theme = Draft['themes'][number]
type Outcome = Theme['outcomes'][number]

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

interface Change {
  kind: 'theme' | 'outcome'
  status: 'new' | 'changed'
  label: string
}

/** Okunanı taslağa katar; neyin yeni, neyin değişen olduğunu döner. */
function mergePaste(d: Draft, r: TymmPasteResult): { draft: Draft; changes: Change[]; same: number } {
  const changes: Change[] = []
  let same = 0
  const themes = d.themes.map(t => ({ ...t, outcomes: [...t.outcomes] }))
  for (const pt of r.themes) {
    const t = themes.find(x => x.ord === pt.ord)
    const label = `${pt.ord}. Tema: ${pt.name}${pt.hours !== null ? ` · ${pt.hours} saat` : ''}`
    if (!t) {
      themes.push({ ord: pt.ord, name: pt.name, hours: pt.hours, outcomes: [] })
      changes.push({ kind: 'theme', status: 'new', label })
    } else if (t.name !== pt.name || (pt.hours !== null && t.hours !== pt.hours)) {
      t.name = pt.name
      t.hours = pt.hours ?? t.hours
      changes.push({ kind: 'theme', status: 'changed', label })
    } else same++
  }
  for (const po of r.outcomes) {
    const t = themes.find(x => x.ord === po.themeOrd)
    if (!t) continue
    const o = t.outcomes.find(x => x.code === po.code)
    const label = `${po.code} ${po.text}`
    if (!o) {
      t.outcomes.push({ code: po.code, ord: po.ord, text: po.text, processItems: po.processItems })
      changes.push({ kind: 'outcome', status: 'new', label })
    } else if ((po.text && o.text !== po.text) || (po.processItems.length && itemsToText(o.processItems) !== itemsToText(po.processItems))) {
      if (po.text) o.text = po.text
      if (po.processItems.length) o.processItems = po.processItems
      changes.push({ kind: 'outcome', status: 'changed', label })
    } else same++
  }
  themes.sort((a, b) => a.ord - b.ord)
  for (const t of themes) t.outcomes.sort((a, b) => a.ord - b.ord)
  return { draft: { ...d, themes }, changes, same }
}

const outcomeCount = (themes: { outcomes: unknown[] }[]) => themes.reduce((s, t) => s + t.outcomes.length, 0)
const hoursOf = (themes: { hours: number | null }[]) => themes.reduce((s, t) => s + (t.hours ?? 0), 0)

export function CurriculumEditor({ courses }: { courses: CurriculumCourse[] }) {
  const router = useRouter()
  const [selected, setSelected] = useState(courses[0]?.id ?? NEW)
  const original = courses.find(c => c.id === selected)
  const base = useMemo(() => (original ? toDraft(original) : emptyDraft()), [original])
  const [draft, setDraft] = useState<Draft>(base)
  const [reason, setReason] = useState('')
  const [pending, start] = useTransition()
  const [open, setOpen] = useState<Set<number>>(new Set())
  const [showMeta, setShowMeta] = useState(!original)

  const dirty = JSON.stringify(draft) !== JSON.stringify(base)
  const totalHours = hoursOf(draft.themes)
  const missingText = draft.themes.reduce((s, t) => s + t.outcomes.filter(o => !o.text.trim()).length, 0)

  function pick(id: string) {
    if (dirty && !window.confirm('Kaydedilmemiş değişiklikler silinecek. Devam edilsin mi?')) return
    setSelected(id)
    const c = courses.find(x => x.id === id)
    setDraft(c ? toDraft(c) : emptyDraft())
    setOpen(new Set())
    setShowMeta(!c)
  }

  const setTheme = (i: number, patch: Partial<Theme>) => setDraft(d => ({ ...d, themes: d.themes.map((t, j) => (j === i ? { ...t, ...patch } : t)) }))
  const setOutcome = (ti: number, oi: number, patch: Partial<Outcome>) =>
    setDraft(d => ({
      ...d,
      themes: d.themes.map((t, j) => (j === ti ? { ...t, outcomes: t.outcomes.map((o, k) => (k === oi ? { ...o, ...patch } : o)) } : t)),
    }))
  const toggle = (i: number) =>
    setOpen(s => {
      const n = new Set(s)
      if (n.has(i)) n.delete(i)
      else n.add(i)
      return n
    })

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
    <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
      {/* Dersler */}
      <aside className="space-y-2 lg:sticky lg:top-24 lg:self-start">
        <p className="px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">Dersler</p>
        <nav aria-label="Dersler" className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
          {courses.map(c => {
            const active = c.id === selected
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => pick(c.id)}
                aria-current={active ? 'true' : undefined}
                className={cn(
                  'min-w-52 shrink-0 rounded-lg border px-3 py-2.5 text-left transition-colors lg:min-w-0',
                  active ? 'border-primary/40 bg-primary/5 ring-1 ring-primary/20' : 'bg-card hover:bg-muted/60'
                )}
              >
                <span className="block text-sm font-medium">{c.name}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground tabular-nums">
                  {c.themes.length} tema · {outcomeCount(c.themes)} çıktı · {hoursOf(c.themes)} saat
                </span>
              </button>
            )
          })}
          <button
            type="button"
            onClick={() => pick(NEW)}
            aria-current={selected === NEW ? 'true' : undefined}
            className={cn(
              'flex min-w-40 shrink-0 items-center gap-2 rounded-lg border border-dashed px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground lg:min-w-0',
              selected === NEW && 'border-primary/40 text-foreground'
            )}
          >
            <Plus className="size-4" aria-hidden />
            Yeni ders
          </button>
        </nav>
      </aside>

      <div className="min-w-0 space-y-6 pb-28">
        {/* Ders kartı */}
        <section className="rounded-xl border bg-card">
          <div className="flex flex-wrap items-start justify-between gap-3 p-5">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold tracking-tight">{draft.name || 'Yeni ders'}</h2>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Badge variant="neutral">{draft.levelExam}</Badge>
                <Badge variant="neutral">{draft.subject}</Badge>
                <Badge variant="neutral" className="font-mono">
                  {draft.codePrefix}.{draft.grade}
                </Badge>
              </div>
            </div>
            <Button type="button" size="sm" variant="ghost" aria-expanded={showMeta} onClick={() => setShowMeta(v => !v)}>
              <Settings2 />
              Ders bilgileri
            </Button>
          </div>

          <dl className="grid grid-cols-2 border-t sm:grid-cols-4">
            <Stat label="Tema" value={draft.themes.length} />
            <Stat label="Öğrenme çıktısı" value={outcomeCount(draft.themes)} />
            <Stat label="Ders saati" value={totalHours} />
            <Stat label="Metni bekleyen" value={missingText} tone={missingText > 0 ? 'warning' : undefined} />
          </dl>

          {totalHours > 0 && (
            <div className="border-t px-5 py-3">
              <div className="flex h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label="Temaların ders saati payı">
                {draft.themes.map((t, i) => (
                  <span
                    key={i}
                    title={`${t.ord}. ${t.name}: ${t.hours ?? 0} saat`}
                    className="h-full border-r border-card last:border-r-0"
                    style={{ width: `${((t.hours ?? 0) / totalHours) * 100}%`, background: `color-mix(in oklch, var(--primary) ${100 - i * 9}%, var(--card))` }}
                  />
                ))}
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">Çubuk, temaların ders saati payını gösterir.</p>
            </div>
          )}

          {showMeta && (
            <div className="grid gap-3 border-t p-5 sm:grid-cols-5">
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
          )}
        </section>

        <ImportPanel draft={draft} onApply={next => setDraft(next)} />

        {/* Temalar */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">Temalar</h2>
            {draft.themes.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setOpen(open.size === draft.themes.length ? new Set() : new Set(draft.themes.map((_, i) => i)))}
              >
                {open.size === draft.themes.length ? 'Hepsini kapat' : 'Hepsini aç'}
              </Button>
            )}
          </div>

          {draft.themes.length === 0 && (
            <p className="rounded-xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">
              Henüz tema yok. Yukarıdan TYMM bağlantısını yapıştırın ya da elle tema ekleyin.
            </p>
          )}

          <ol className="space-y-2">
            {draft.themes.map((t, ti) => {
              const isOpen = open.has(ti)
              const waiting = t.outcomes.filter(o => !o.text.trim()).length
              return (
                <li key={ti} className="overflow-hidden rounded-xl border bg-card">
                  <button
                    type="button"
                    onClick={() => toggle(ti)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-sm font-semibold text-primary tabular-nums">
                      {t.ord}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{t.name || 'Adsız tema'}</span>
                      <span className="block text-xs text-muted-foreground tabular-nums">
                        {t.outcomes.length} çıktı{t.hours !== null ? ` · ${t.hours} ders saati` : ''}
                      </span>
                    </span>
                    {waiting > 0 && <Badge variant="warning">{waiting} metin bekliyor</Badge>}
                    <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', isOpen && 'rotate-180')} aria-hidden />
                  </button>

                  {isOpen && (
                    <div className="space-y-4 border-t bg-muted/20 p-4">
                      <div className="flex flex-wrap items-end gap-2">
                        <div className="w-16 space-y-1">
                          <Label htmlFor={`tord-${ti}`} className="text-xs">Sıra</Label>
                          <Input id={`tord-${ti}`} inputMode="numeric" value={String(t.ord)} onChange={e => setTheme(ti, { ord: Number(e.target.value) || 0 })} />
                        </div>
                        <div className="min-w-48 flex-1 space-y-1">
                          <Label htmlFor={`tname-${ti}`} className="text-xs">Tema adı</Label>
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
                          size="sm"
                          variant="ghost"
                          className="text-muted-foreground"
                          onClick={() => {
                            setDraft(d => ({ ...d, themes: d.themes.filter((_, j) => j !== ti) }))
                            setOpen(new Set())
                          }}
                        >
                          <Trash2 />
                          Temayı kaldır
                        </Button>
                      </div>

                      <ul className="space-y-3">
                        {t.outcomes.map((o, oi) => (
                          <li key={oi} className="space-y-2 rounded-lg border bg-card p-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <Input
                                aria-label="Çıktı kodu"
                                className="h-8 w-36 font-mono text-xs"
                                value={o.code}
                                onChange={e =>
                                  setOutcome(ti, oi, { code: e.target.value.toLocaleUpperCase('tr'), ord: Number(e.target.value.split('.').pop()) || o.ord })
                                }
                              />
                              {!o.text.trim() && <Badge variant="warning">Metin bekleniyor</Badge>}
                              <span className="ml-auto text-xs text-muted-foreground">{o.processItems.length} süreç bileşeni</span>
                              <Button
                                type="button"
                                size="icon-sm"
                                variant="ghost"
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
                          </li>
                        ))}
                      </ul>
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
                  )}
                </li>
              )
            })}
          </ol>

          <Button
            type="button"
            variant="outline"
            onClick={() => {
              const ord = (draft.themes[draft.themes.length - 1]?.ord ?? 0) + 1
              setDraft(d => ({ ...d, themes: [...d.themes, { ord, name: '', hours: null, outcomes: [] }] }))
              setOpen(new Set([draft.themes.length]))
            }}
          >
            <Plus />
            Tema ekle
          </Button>
        </section>
      </div>

      {/* Kaydet çubuğu: yalnız değişiklik varken. */}
      {dirty && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-card/85">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
            <p className="text-sm font-medium">Kaydedilmemiş değişiklikler</p>
            <Input
              aria-label="Gerekçe"
              className="min-w-56 flex-1"
              placeholder="Gerekçe (Yönetim Kaydı’na yazılır, en az 10 karakter)"
              value={reason}
              onChange={e => setReason(e.target.value)}
            />
            <Button type="button" variant="ghost" disabled={pending} onClick={() => setDraft(base)}>
              <RotateCcw />
              Geri al
            </Button>
            <Button type="button" disabled={pending || reason.trim().length < 10 || !draft.name.trim()} onClick={save}>
              {pending && <Loader2 className="animate-spin" />}
              Kaydet
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: 'warning' }) {
  return (
    <div className="border-r px-5 py-3 last:border-r-0 max-sm:[&:nth-child(2)]:border-r-0 max-sm:[&:nth-child(-n+2)]:border-b">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn('text-xl font-semibold tabular-nums', tone === 'warning' && 'text-warning-foreground')}>{value}</dd>
    </div>
  )
}

function ImportPanel({ draft, onApply }: { draft: Draft; onApply: (next: Draft) => void }) {
  const [url, setUrl] = useState('')
  const [paste, setPaste] = useState('')
  const [source, setSource] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ result: TymmPasteResult; changes: Change[]; same: number; next: Draft; gradeWarning: string | null } | null>(null)
  const [fetching, start] = useTransition()

  function read(text: string, from: string, grade: number | null = null) {
    const result = parseTymmPaste(text, { codePrefix: draft.codePrefix, grade: draft.grade })
    const merged = mergePaste(draft, result)
    setSource(from)
    setPreview({
      result,
      ...merged,
      next: merged.draft,
      gradeWarning: grade !== null && grade !== draft.grade ? `Sayfa ${grade}. sınıfa ait; seçili ders ${draft.grade}. sınıf.` : null,
    })
  }

  function fetchLink() {
    start(async () => {
      const r = await importTymmAction(url)
      if ('error' in r) {
        toast.error(r.error)
        return
      }
      read(r.text, r.title ?? 'TYMM', r.grade)
      if (r.missing > 0) toast.warning(`${r.missing} tema sayfası okunamadı.`)
    })
  }

  return (
    <section className="rounded-xl border bg-card p-5">
      <div className="mb-3">
        <h2 className="text-sm font-semibold">TYMM’den al</h2>
        <p className="text-xs text-muted-foreground">Önce önizlenir; “Taslağa uygula” ve ardından kaydetmeden hiçbir şey değişmez.</p>
      </div>
      <Tabs defaultValue="link">
        <TabsList>
          <TabsTrigger value="link">
            <Link2 />
            Bağlantı
          </TabsTrigger>
          <TabsTrigger value="paste">
            <ClipboardPaste />
            Metin yapıştır
          </TabsTrigger>
        </TabsList>
        <TabsContent value="link" className="space-y-2 pt-2">
          <form
            className="flex flex-wrap gap-2"
            onSubmit={e => {
              e.preventDefault()
              if (url.trim()) fetchLink()
            }}
          >
            <Input
              aria-label="TYMM bağlantısı"
              className="min-w-64 flex-1"
              placeholder="https://tymm.meb.gov.tr/ogretim-programlari/matematik-dersi/12"
              value={url}
              onChange={e => setUrl(e.target.value)}
            />
            <Button type="submit" disabled={fetching || !url.trim()}>
              {fetching && <Loader2 className="animate-spin" />}
              {fetching ? 'Getiriliyor…' : 'Getir'}
            </Button>
          </form>
          <p className="text-xs text-muted-foreground">
            Sınıfın sayfası (bütün temalar) ya da tek bir tema sayfası. tymm.meb.gov.tr › Öğretim Programları › ders › sınıf.
          </p>
        </TabsContent>
        <TabsContent value="paste" className="space-y-2 pt-2">
          <Textarea
            rows={5}
            value={paste}
            onChange={e => setPaste(e.target.value)}
            aria-label="TYMM metni"
            placeholder={'1. TEMA: Geometrik Şekiller 36 ders saati\nMAT.10.1.1. …\na) …'}
          />
          <Button type="button" size="sm" variant="outline" disabled={!paste.trim()} onClick={() => read(paste, 'Yapıştırılan metin')}>
            Oku
          </Button>
        </TabsContent>
      </Tabs>

      {preview && (
        <div className="mt-4 space-y-3 rounded-lg border bg-muted/30 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="mr-auto text-sm font-medium">{source}</p>
            <Badge variant="success">{preview.changes.filter(c => c.status === 'new').length} yeni</Badge>
            <Badge variant="info">{preview.changes.filter(c => c.status === 'changed').length} değişen</Badge>
            <Badge variant="neutral">{preview.same} aynı</Badge>
            {preview.result.errors.length > 0 && <Badge variant="destructive">{preview.result.errors.length} okunmayan satır</Badge>}
          </div>
          {preview.gradeWarning && <p className="text-sm text-warning-foreground">{preview.gradeWarning}</p>}
          {preview.changes.length > 0 ? (
            <ul className="max-h-64 space-y-1 overflow-y-auto text-sm">
              {preview.changes.map((c, i) => (
                <li key={i} className={cn('flex items-start gap-2', c.kind === 'outcome' && 'pl-4')}>
                  <Badge variant={c.status === 'new' ? 'success' : 'info'} className="mt-0.5 shrink-0">
                    {c.status === 'new' ? 'Yeni' : 'Değişen'}
                  </Badge>
                  <span className={cn('min-w-0', c.kind === 'theme' ? 'font-medium' : 'text-muted-foreground')}>{c.label}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Katalogla birebir aynı; uygulanacak değişiklik yok.</p>
          )}
          {preview.result.errors.length > 0 && (
            <ul className="space-y-1 text-xs text-destructive-foreground">
              {preview.result.errors.map((e, i) => (
                <li key={i}>
                  {e.line > 0 ? `${e.line}. satır: ` : ''}
                  {e.error} <span className="text-muted-foreground">({e.raw.slice(0, 80)})</span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setPreview(null)}>
              Vazgeç
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={preview.changes.length === 0}
              onClick={() => {
                onApply(preview.next)
                setPreview(null)
                setPaste('')
                toast.success('Taslağa uygulandı. Kaydetmek için alttaki çubuğu kullanın.')
              }}
            >
              Taslağa uygula
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
