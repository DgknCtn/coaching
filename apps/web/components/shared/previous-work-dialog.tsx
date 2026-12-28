'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Loader2, Search } from 'lucide-react'
import { markDoneBeforeAction, revertUnitsAction } from '@/app/(dashboard)/teacher/students/[studentId]/books/[bookId]/map-actions'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { bookPlanSummary } from '@/lib/book-plan-summary'
import { printedNumber, type BookMapBook } from '@/lib/book-map'
import { resolvePlanScope } from '@/lib/plan-scope'
import { canMark, markSection, previousWorkUnits, sectionMark, withPreviousWork, type MarkKind } from '@/lib/previous-work'
import { actionToast } from '@/lib/undo-toast'
import { describeSelection, parseUnitInput } from '@/lib/unit-input'
import { formatUnitCount, unitLabel } from '@/lib/unit-labels'
import { cn } from '@/lib/utils'

const MARKS: { kind: MarkKind; label: string }[] = [
  { kind: 'none', label: 'Yok' },
  { kind: 'half', label: 'Yarım' },
  { kind: 'done', label: 'Bitti' },
]

/**
 * "BU KİTAPTA DAHA ÖNCE YAPILAN VAR MI?" (Revize 4.0, Parça 3). Kitap atanınca
 * açılır, Kitaplar sayfasından da açılabilir. Kaydedilenler bitmiş sayılır ama
 * haftalık çalışmaya ve tempoya girmez.
 */
export function PreviousWorkDialog({ studentId, book, onClose }: { studentId: string; book: BookMapBook; onClose: () => void }) {
  const router = useRouter()
  const [busy, startTransition] = useTransition()
  const saved = useMemo(() => previousWorkUnits(book), [book])
  const [done, setDone] = useState<Set<string>>(saved)
  const [text, setText] = useState(() => describeSelection(book, saved))
  const [chosen, setChosen] = useState<string>()
  /** "Yarım"a basıldı, sayı henüz yazılmadı. */
  const [halfOpen, setHalfOpen] = useState<ReadonlySet<string>>(new Set())
  const unit = unitLabel(book.trackingMode)
  const parsed = useMemo(() => parseUnitInput(text, book, chosen), [text, book, chosen])

  const scope = resolvePlanScope(withPreviousWork(book, done))
  const plan = bookPlanSummary({ ...scope, previouslyCompleted: scope.previousUnits, trackingMode: book.trackingMode })

  function update(next: Set<string>) {
    setDone(next)
    setText(describeSelection(book, next))
    setChosen(undefined)
  }
  function type(value: string, sectionId?: string) {
    setText(value)
    setChosen(sectionId)
    const r = parseUnitInput(value, book, sectionId)
    if (r.kind === 'empty') setDone(new Set())
    if (r.kind !== 'ok') return
    // Ödevle bitmiş sayfa yazılmışsa sayılmaz; o zaten gerçek çalışma.
    const open = new Set(book.sections.flatMap(s => s.tests.filter(t => t.state !== 'completed' || t.previouslyDone).map(t => t.id)))
    setDone(new Set(r.unitIds.filter(id => open.has(id))))
    setHalfOpen(new Set())
  }
  function setHalf(id: string, on: boolean) {
    setHalfOpen(prev => {
      const next = new Set(prev)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  }

  function save() {
    const added = [...done].filter(id => !saved.has(id))
    const removed = [...saved].filter(id => !done.has(id))
    if (added.length === 0 && removed.length === 0) return onClose()
    startTransition(async () => {
      const undoId = crypto.randomUUID()
      let undoable: string | undefined
      for (const [ids, action] of [[added, markDoneBeforeAction], [removed, revertUnitsAction]] as const) {
        if (ids.length === 0) continue
        const r = await action(studentId, book.bookId, { assignmentId: book.assignmentId, unitIds: ids }, undoId)
        if (r.error) {
          toast.error(r.error)
          return
        }
        undoable = r.undoId ?? undoable
      }
      actionToast(`${formatUnitCount(done.size, book.trackingMode)} önceden yapılmış olarak kaydedildi.`, studentId, undoable, () => router.refresh())
      router.refresh()
      onClose()
    })
  }

  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Bu kitapta daha önce yapılan var mı?</DialogTitle>
          <DialogDescription>{book.title} · Yalnız yapılanlara dokun.</DialogDescription>
        </DialogHeader>

        <div>
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={text}
              onChange={e => type(e.target.value)}
              disabled={busy}
              autoComplete="off"
              aria-label={`Önceden yapılan ${unit} numaraları`}
              aria-describedby="previous-work-status"
              placeholder={book.trackingMode === 'page' ? 'Sayfaları yaz: 2-26, 28-45, 98-112' : 'Testleri yaz: 1-5, 8'}
              className="pl-8"
            />
          </div>
          <p id="previous-work-status" role="status" className={cn('mt-1 min-h-4 text-xs', parsed.kind === 'error' ? 'text-destructive' : 'text-muted-foreground')}>
            {parsed.kind === 'error' ? parsed.message : parsed.kind === 'ask' ? 'Hangi konu?' : 'ya da aşağıdan seç'}
          </p>
          {parsed.kind === 'ask' && (
            <div className="mt-1 flex max-h-28 flex-wrap gap-1 overflow-y-auto">
              {parsed.options.map(o => (
                <Button key={o.sectionId} size="xs" variant="outline" onClick={() => type(text, o.sectionId)}>
                  {o.label}
                </Button>
              ))}
            </div>
          )}
        </div>

        <ul className="min-h-0 flex-1 divide-y overflow-y-auto rounded-md border">
          {book.sections.filter(s => s.tests.length > 0).map(section => {
            const mark = sectionMark(section, done, book.trackingMode)
            const kind: MarkKind = halfOpen.has(section.id) && mark.kind === 'none' ? 'half' : mark.kind
            const numbers = section.tests.map(t => printedNumber(t, book.trackingMode))
            const first = Math.min(...numbers)
            const last = Math.max(...numbers)
            return (
              <li key={section.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
                <span className="min-w-0 flex-1 basis-40 text-sm">
                  {section.title}{' '}
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {first === last ? first : `${first}-${last}`}
                  </span>
                </span>
                {!canMark(section) ? (
                  <span className="text-xs text-muted-foreground">Ödevle bitti</span>
                ) : (
                  <>
                    {kind === 'half' && (
                      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Input
                          type="number"
                          inputMode="numeric"
                          min={first}
                          max={last}
                          autoFocus={mark.kind === 'none'}
                          aria-label={`${section.title}: kaçıncı ${unit === 'sayfa' ? 'sayfaya' : 'teste'} kadar`}
                          defaultValue={mark.upTo ?? ''}
                          key={`${section.id}-${mark.kind === 'half' && !halfOpen.has(section.id) ? mark.upTo : 'yaz'}`}
                          onChange={e => {
                            setHalf(section.id, true)
                            const upTo = Number(e.target.value)
                            if (e.target.value && upTo >= first) update(markSection(done, section, { kind: 'half', upTo }, book.trackingMode))
                          }}
                          onBlur={() => setHalf(section.id, false)}
                          className="h-8 w-20 max-md:h-11"
                        />
                        {unit === 'sayfa' ? '. sayfaya' : '. teste'} kadar
                      </label>
                    )}
                    <div role="group" aria-label={section.title} className="flex rounded-md border p-0.5">
                      {MARKS.map(m => (
                        <button
                          key={m.kind}
                          type="button"
                          disabled={busy}
                          aria-pressed={kind === m.kind}
                          onClick={() => {
                            setHalf(section.id, m.kind === 'half')
                            if (m.kind === 'half') {
                              if (mark.kind === 'done') update(markSection(done, section, { kind: 'none' }, book.trackingMode))
                            } else update(markSection(done, section, { kind: m.kind }, book.trackingMode))
                          }}
                          className={cn(
                            'rounded px-2.5 py-1 text-xs transition-colors max-md:px-3 max-md:py-2.5',
                            kind !== m.kind && 'text-muted-foreground hover:text-foreground',
                            kind === m.kind && (m.kind === 'none' ? 'bg-muted font-medium' : 'bg-success-subtle font-medium text-success-foreground')
                          )}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </li>
            )
          })}
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm tabular-nums" aria-live="polite">
            <strong className="font-semibold">{formatUnitCount(done.size, book.trackingMode)}</strong> önceden yapılmış · {scope.totalUnits - scope.completedUnits} kaldı
            {plan.pace && ` · haftada ${plan.pace.replace('/hafta', '')}`}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" disabled={busy} onClick={onClose}>
              {saved.size > 0 ? 'Vazgeç' : 'Hiçbiri, geç'}
            </Button>
            <Button disabled={busy || parsed.kind === 'error' || parsed.kind === 'ask'} onClick={save}>
              {busy && <Loader2 className="animate-spin" />}
              Kaydet
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
