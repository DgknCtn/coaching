'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from 'react'
import {
  CalendarClock,
  Check,
  CheckCheck,
  ListMinus,
  Loader2,
  MoreVertical,
  Plus,
  Reply,
  Search,
  Undo2,
  X,
  type LucideIcon,
} from 'lucide-react'
import type { BookMapBook } from '@/lib/book-map'
import { selectionActions, selectionSummary, unitsForAction, type SelectionAction } from '@/lib/bulk-actions'
import { todayDateString } from '@/lib/homework-status'
import { describeSelection, parseUnitInput, sectionShortLabel } from '@/lib/unit-input'
import { unitLabel } from '@/lib/unit-labels'
import { BookMapLegend } from '@/components/shared/book-map-grid'
import { InfoHint } from '@/components/shared/info-hint'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export interface BarUnit {
  id: string
  homeworkItemId: string | null
}

type Result = { error?: string } | void
/** "Tamamlandı işle" sorusunun yanıtı: gün ya da kitap atanmadan önce. */
export type StudiedWhen = { on: string } | 'before_assignment'

export interface SelectionBarProps {
  book: BookMapBook
  selectedIds: Set<string>
  plannedIds: Set<string>
  onSelect: (unitIds: string[]) => void
  onAssign: (unitIds: string[]) => void
  onComplete: (units: BarUnit[], when: StudiedWhen) => Promise<Result>
  /** 'assign' ve 'complete' dışındaki işlemler. */
  onAction: (action: Exclude<SelectionAction, 'assign' | 'complete'>, units: (BarUnit & { state: string })[]) => Promise<Result>
}

const ACTION: Record<SelectionAction, { label: string; icon: LucideIcon }> = {
  assign: { label: 'Bu haftanın ödevine ekle', icon: Plus },
  complete: { label: 'Tamamlandı işle', icon: Check },
  carry_next: { label: 'Gelecek haftaya devret', icon: CalendarClock },
  release: { label: 'Ödevden çıkar', icon: ListMinus },
  approve: { label: 'Onayla', icon: CheckCheck },
  return: { label: 'Geri gönder', icon: Reply },
  revert: { label: 'Tamamlanmayı geri al', icon: Undo2 },
}

/**
 * SABİT SEÇİM ÇUBUĞU (Revize 4.0, madde 19-24). Harita başlığının yerinde durur
 * ve kaydırınca üstte kalır. Yüksekliği seçimle DEĞİŞMEZ: seçim yapınca harita
 * kaymaz. Yalnız seçilen sayfanın durumuna uyan işlemler görünür; sığmayan üç
 * noktaya girer.
 */
export function SelectionBar({ book, selectedIds, plannedIds, onSelect, onAssign, onComplete, onAction }: SelectionBarProps) {
  const [busy, startTransition] = useTransition()
  const [askWhen, setAskWhen] = useState(false)
  /** Konu listesi yazarken açılmaz (odağı alır); Enter ya da dokunuş açar. */
  const [asking, setAsking] = useState(false)
  const unit = unitLabel(book.trackingMode)

  const all = useMemo(
    () => book.sections.flatMap(section => section.tests.map(t => ({ ...t, section, planned: plannedIds.has(t.id) }))),
    [book, plannedIds]
  )
  const units = useMemo(() => all.filter(u => selectedIds.has(u.id)), [all, selectedIds])
  const actions = useMemo(() => selectionActions(units), [units])
  const overdue = all.filter(u => u.state === 'overdue')
  const waiting = all.filter(u => u.state === 'pending_approval')

  /* --- Kutu: yazılan seçer, haritadan seçilen kutuya yazılır --- */
  const [text, setText] = useState('')
  const [chosenSection, setChosenSection] = useState<string>()
  const written = useRef('')
  const parsed = useMemo(() => parseUnitInput(text, book, chosenSection), [text, book, chosenSection])
  const key = [...selectedIds].sort().join()

  useEffect(() => {
    // Seçim kutudan geldiyse yazıya dokunulmaz ("eşkenar 1-5" yazarken değişmesin).
    if (key === written.current) return
    written.current = key
    setText(describeSelection(book, selectedIds))
    setChosenSection(undefined)
  }, [key, book, selectedIds])

  function apply(unitIds: string[]) {
    written.current = [...unitIds].sort().join()
    onSelect(unitIds)
  }
  function type(value: string) {
    setText(value)
    setChosenSection(undefined)
    const next = parseUnitInput(value, book)
    if (next.kind === 'ok') apply(next.unitIds)
    else if (selectedIds.size > 0) apply([])
  }
  function choose(sectionId: string) {
    setChosenSection(sectionId)
    const next = parseUnitInput(text, book, sectionId)
    if (next.kind === 'ok') apply(next.unitIds)
  }
  function clear() {
    setText('')
    apply([])
  }
  function submit() {
    if (parsed.kind === 'ask') return setAsking(true)
    if (parsed.kind !== 'ok') return
    const ids = unitsForAction('assign', all.filter(u => parsed.unitIds.includes(u.id))).map(u => u.id)
    if (ids.length === 0) return
    onAssign(ids)
    clear()
  }

  /* --- İşlemler --- */
  function run(action: SelectionAction) {
    const target = unitsForAction(action, units)
    if (action === 'assign') {
      onAssign(target.map(u => u.id))
      return
    }
    if (action === 'complete') {
      setAskWhen(true)
      return
    }
    if (action === 'revert' && !window.confirm(`${target.length} çalışmanın tamamlanma kaydı geri alınacak. Devam edilsin mi?`)) return
    if (action === 'release' && !window.confirm(`${target.length} ${unit} ödevden çıkarılsın mı? Öğrencinin listesinden de düşer, kitapta yeniden "kalan" olur.`)) return
    startTransition(async () => {
      const r = await onAction(action, target)
      if (!r?.error) clear()
    })
  }
  function complete(when: StudiedWhen) {
    setAskWhen(false)
    startTransition(async () => {
      const r = await onComplete(unitsForAction('complete', units), when)
      if (!r?.error) clear()
    })
  }

  const sections = [...new Set(units.map(u => u.section))]
  const plain = new Set(units.map(u => u.state)).size === 1 && units[0].state !== 'completed' && sections.length === 1
  const summary = units.length === 0 ? '' : plain ? `${units.length} ${unit} · ${sectionShortLabel(sections[0].title) ?? sections[0].title}` : selectionSummary(units, unit)

  const message = text.trim() && parsed.kind === 'error' ? parsed.message : null

  return (
    <div data-sticky-map className="sticky top-[var(--book-row-h,0px)] z-20 rounded-t-xl border-b bg-card shadow-sm max-md:top-[calc(3.5rem+var(--book-row-h,0px))]">
      {/* Düzen ekranın değil SÜTUNUN genişliğine bağlı: 1024 pikselde yan plan
          açıkken sütun telefon kadar dardır. */}
      <div className="flex h-28 flex-col justify-center gap-1.5 px-3 @min-[40rem]:h-12 @min-[40rem]:flex-row @min-[40rem]:items-center @min-[40rem]:justify-start @min-[40rem]:gap-3">
        <div className="flex min-w-0 shrink-0 items-center gap-2">
          <h2 className={cn('flex shrink-0 items-center gap-1 text-sm font-semibold', units.length > 0 && '@max-[40rem]:hidden xl:hidden')}>
            <span className={cn(units.length > 0 && 'sr-only')}>Kitap Haritası</span>
            {units.length === 0 && (
              <InfoHint label="Kitap haritası hakkında" className="@max-[40rem]:p-1">
                Seçmek durum değiştirmez; değişiklik yalnız bir işleme basınca olur. Yüzde onaylanmış işten hesaplanır.
              </InfoHint>
            )}
          </h2>
          <div className="relative min-w-0 flex-1 @min-[40rem]:w-44 @min-[40rem]:flex-none @min-[62rem]:w-56">
            <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={text}
              onChange={e => type(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  submit()
                } else if (e.key === 'Escape') clear()
              }}
              aria-label={`Haritadan ${unit} seç`}
              aria-invalid={!!message}
              aria-describedby="selection-bar-status"
              autoComplete="off"
              placeholder={placeholderFor(book)}
              className={cn('h-8 pl-8 text-sm @max-[40rem]:h-11', units.length > 0 && 'border-primary')}
            />
          </div>
          {units.length > 0 && (
            <Button size="sm" variant="ghost" onClick={clear} disabled={busy} className="@min-[40rem]:hidden">
              <X /> Temizle
            </Button>
          )}
        </div>

        <div className="flex min-w-0 items-center gap-x-2 gap-y-1 @max-[40rem]:flex-wrap @min-[40rem]:flex-1">
          <p id="selection-bar-status" role="status" className={cn('min-w-0 truncate text-xs tabular-nums', message ? 'text-destructive' : 'font-medium', !message && !summary && 'hidden', summary && 'max-w-[45%] shrink-0 @max-[40rem]:max-w-none @max-[40rem]:basis-full')} title={message ?? summary}>
            {message ?? summary}
          </p>
          {parsed.kind === 'ask' && (
            <DropdownMenu open={asking} onOpenChange={setAsking}>
              <DropdownMenuTrigger render={<Button size="sm" variant="outline" />}>Hangi konu?</DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="max-h-72 w-72 overflow-y-auto">
                {parsed.options.map(o => (
                  <DropdownMenuItem key={o.sectionId} onClick={() => choose(o.sectionId)}>
                    {o.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {units.length > 0 ? (
            <FittingActions key={actions.map(a => a.action + a.count).join()} actions={actions} busy={busy} onRun={run} />
          ) : (
            /* Uyarılar SAĞDA (Revize 4.1 D8): dokununca satırın solunda
               "Onayla" belirir; ikinci dokunuş yanlışlıkla onaylamamalı. */
            <div className="ml-auto flex min-w-0 items-center gap-2 @max-[40rem]:flex-wrap @max-[40rem]:justify-end">
              <BookMapLegend book={book} className="hidden flex-nowrap @min-[62rem]:flex" />
              <Alert units={overdue} text="süresi geçti" className="border-destructive-border bg-destructive-subtle text-destructive-foreground" onSelect={onSelect} />
              <Alert units={waiting} text="onay bekliyor" className="border-info-border bg-info-subtle text-info-foreground" onSelect={onSelect} />
            </div>
          )}
          {units.length > 0 && (
            <Button size="sm" variant="ghost" onClick={clear} disabled={busy} className="shrink-0 @max-[40rem]:hidden">
              <X /> Temizle
            </Button>
          )}
        </div>
      </div>
      {askWhen && <WhenDialog count={unitsForAction('complete', units).length} unit={unit} onClose={() => setAskWhen(false)} onPick={complete} />}
    </div>
  )
}

/** Kutunun örneği kitabın kendi numarasından: tekrar eden numarada konu adıyla. */
function placeholderFor(book: BookMapBook): string {
  const free = book.sections.find(s => s.tests.some(t => t.state === 'not_assigned')) ?? book.sections[0]
  if (!free) return ''
  const ids = free.tests.filter(t => t.state === 'not_assigned').slice(0, 10).map(t => t.id)
  const full = describeSelection(book, new Set(ids))
  // Uzun konu adı kutuya sığmaz: ilk kelimesi yetiyorsa o yazılır.
  const short = full.startsWith(free.title) ? free.title.split(' ')[0] + full.slice(free.title.length) : full
  const r = parseUnitInput(short, book)
  return `${book.trackingMode === 'page' ? 'Sayfa' : 'Test'} yaz: ${r.kind === 'ok' && r.unitIds.join() === ids.join() ? short : full}`
}

function Alert({ units, text, className, onSelect }: { units: { id: string }[]; text: string; className: string; onSelect: (ids: string[]) => void }) {
  if (units.length === 0) return null
  return (
    <button
      type="button"
      onClick={() => onSelect(units.map(u => u.id))}
      className={cn('shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums transition-opacity hover:opacity-80 max-md:py-2', className)}
    >
      {units.length} {text}
    </button>
  )
}

type Actions = ReturnType<typeof selectionActions>

/** Satıra sığan düğmeler görünür, sığmayan üç noktaya girer (gizli ölçü satırıyla). */
function FittingActions({ actions, busy, onRun }: { actions: Actions; busy: boolean; onRun: (a: SelectionAction) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const ruler = useRef<HTMLDivElement>(null)
  const inline = actions.filter(a => !a.menuOnly)
  const [fits, setFits] = useState(inline.length)

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      const widths = [...(ruler.current?.children ?? [])].map(c => (c as HTMLElement).offsetWidth + 6)
      const total = widths.reduce((a, b) => a + b, 0)
      const hasMenu = actions.length > widths.length
      if (total + (hasMenu ? 34 : 0) <= el.clientWidth) return setFits(widths.length)
      let used = 34
      let n = 0
      while (n < widths.length && used + widths[n] <= el.clientWidth) used += widths[n++]
      // Birincil düğme en dar ekranda bile menüye düşmez.
      setFits(Math.max(1, n))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [actions])

  const shown = inline.slice(0, fits)
  const menu = actions.filter(a => !shown.includes(a))
  const button = (a: Actions[number]) => {
    const { label, icon: Icon } = ACTION[a.action]
    return (
      <Button key={a.action} size="sm" variant={a.primary ? 'default' : 'outline'} disabled={busy} onClick={() => onRun(a.action)} className="shrink-0">
        {busy && a.primary ? <Loader2 className="animate-spin" /> : <Icon />}
        {label} <span className="tabular-nums">({a.count})</span>
      </Button>
    )
  }

  return (
    <div ref={box} className="relative flex min-w-0 flex-1 items-center gap-1.5">
      <div ref={ruler} aria-hidden inert className="pointer-events-none invisible absolute left-0 top-0 flex h-0 gap-1.5 overflow-hidden">
        {inline.map(button)}
      </div>
      {shown.map(button)}
      {menu.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger aria-label="Diğer işlemler" disabled={busy} className="shrink-0 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted max-md:p-2.5">
            <MoreVertical className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            {menu.map(a => {
              const { label, icon: Icon } = ACTION[a.action]
              return (
                <DropdownMenuItem key={a.action} onClick={() => onRun(a.action)}>
                  <Icon className="size-4 shrink-0" />
                  {label} ({a.count})
                </DropdownMenuItem>
              )
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}

function WhenDialog({ count, unit, onClose, onPick }: { count: number; unit: string; onClose: () => void; onPick: (when: StudiedWhen) => void }) {
  const [other, setOther] = useState(false)
  const [day, setDay] = useState(todayDateString())
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{count} {unit} ne zaman yapıldı?</DialogTitle>
          <DialogDescription>Önceden yapılmış iş bitmiş sayılır; haftalık çalışmaya ve tempoya girmez.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-2">
          <Button onClick={() => onPick({ on: todayDateString() })}>Bugün</Button>
          {other ? (
            <form
              className="flex gap-2"
              onSubmit={e => {
                e.preventDefault()
                if (day) onPick({ on: day })
              }}
            >
              <Input type="date" aria-label="Çalışmanın yapıldığı gün" value={day} max={todayDateString()} required autoFocus onChange={e => setDay(e.target.value)} className="min-w-0 flex-1" />
              <Button type="submit" variant="outline">Kaydet</Button>
            </form>
          ) : (
            <Button variant="outline" onClick={() => setOther(true)}>Başka gün</Button>
          )}
          <Button variant="outline" onClick={() => onPick('before_assignment')}>Önceden yapılmış (kitap verilmeden önce)</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
