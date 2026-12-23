'use client'

import Link from 'next/link'
import { useId, useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Check, CheckCircle2, ChevronDown, ChevronRight, Circle, Loader2, RotateCcw, Undo2 } from 'lucide-react'
import { revertWorkItemsAction, submitWorkItemsAction } from './haftam/actions'
import { focusWork } from '@iz/shared/focus'
import { FocusStart } from './haftam/focus-start'
import { WorkProgress } from '@/components/shared/work-progress'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { batchStateLabel, BATCH_STATE_VARIANT, deriveBatchState, testStateLabel, todayDateString } from '@/lib/homework-status'
import { formatUnitCount } from '@/lib/unit-labels'
import { describeItem, describeItems, pendingUpTo, workCards, type WorkCard } from '@iz/shared/work-cards'
import { upToLabel } from '@iz/shared/work-summary'
import type { StudentBatch, StudentHomeworkItem } from '@iz/shared/loaders/student-homework'

// ÖĞRENCİNİN ÖDEV KARTI (web-ux-plan O2, O3).
//
// 24 sayfa 24 satır değil tek kart: hangi sayfalar, ne kadarı bitti, tek
// dokunuşta "Hepsini bitirdim" ya da "Şu sayfaya kadar [12] Bitirdim".
// Tek tek işaretlemek "Tek tek göster" altında duruyor. Kartın hesabı mobil
// ile ortak: @iz/shared/work-cards.

type Card = WorkCard<StudentHomeworkItem>

export function HomeworkList({ batches }: { batches: StudentBatch[] }) {
  return (
    <div className="space-y-3">
      {batches.map(batch => (
        <BatchCard key={batch.id} batch={batch} />
      ))}
    </div>
  )
}

const longDate = (date: string) =>
  new Date(date).toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })

function BatchCard({ batch }: { batch: StudentBatch }) {
  const cards = workCards(batch)
  const state = deriveBatchState({ dueDate: batch.due_date, items: batch.homework_items ?? [] })
  // R5.1: çalışmanın gerçekten yapıldığı gün ("dün çalıştım, bugün
  // işaretliyorum"). Onayda test_completions.studied_on'a taşınır.
  const [studiedOn, setStudiedOn] = useState(todayDateString())

  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b px-4 py-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
            {batch.title || (batch.due_date ? longDate(batch.due_date) : 'Ödev')}
            {/* "Yapılacak" kartın kendisinden belli; rozet yalnız farklı durumda. */}
            {state !== 'assigned' && <Badge variant={BATCH_STATE_VARIANT[state]}>{batchStateLabel(state, 'student')}</Badge>}
          </p>
          {batch.due_date && <p className="mt-1 text-xs text-muted-foreground">Teslim: {longDate(batch.due_date)}</p>}
        </div>
        {cards.some(c => c.pending.length > 0) && (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            Çalıştığım gün
            <input
              type="date"
              value={studiedOn}
              max={todayDateString()}
              onChange={e => setStudiedOn(e.target.value)}
              className="h-9 rounded-md border border-input bg-card px-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:h-8 md:text-xs"
            />
          </label>
        )}
      </div>

      {/* Ödev notu (R6-05). Boşsa hiçbir başlık/kutu gösterilmez. */}
      {batch.description?.trim() && (
        <p className="border-b bg-muted/30 px-4 py-2.5 text-sm">
          <span className="font-medium">Not: </span>
          <span className="text-muted-foreground">{batch.description.trim()}</span>
        </p>
      )}

      <div className="divide-y">
        {cards.map(card => (
          <WorkBlock key={card.key} card={card} studiedOn={studiedOn} />
        ))}
      </div>
    </div>
  )
}

function WorkBlock({ card, studiedOn }: { card: Card; studiedOn: string }) {
  const [isPending, startTransition] = useTransition()
  const [open, setOpen] = useState(false)
  const [upTo, setUpTo] = useState('')
  const upToId = useId()

  const count = (n: number) => formatUnitCount(n, card.trackingMode)
  const selection = upTo === '' ? [] : pendingUpTo(card, card.upTo === 'number' ? Number(upTo) : upTo)

  // GEÇİŞTEN BAĞIMSIZ: teslim sonrası sayfa yenilenince bu kart yeniden
  // oluşabilir; bildirimdeki "Geri al" o zaman da çalışmalı (Haftam kartıyla
  // aynı neden).
  async function runUndo(ids: string[]) {
    const res = await revertWorkItemsAction(ids)
    if (res.error) toast.error(res.error)
    else toast.success('Geri alındı.')
  }

  function finish(items: StudentHomeworkItem[]) {
    const ids = items.map(i => i.id)
    startTransition(async () => {
      const res = await submitWorkItemsAction(ids, studiedOn)
      if (res.error) {
        toast.error(res.error)
        return
      }
      setUpTo('')
      toast.success(`${count(res.count ?? ids.length)} öğretmenine gönderildi.`, {
        action: { label: 'Geri al', onClick: () => void runUndo(ids) },
      })
    })
  }

  const finishAll = card.pending.length > 1 ? 'Hepsini bitirdim' : 'Bitirdim'

  return (
    <div className="space-y-3 p-4">
      <div>
        <p className="font-medium">{card.what}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {card.bookTitle}
          {card.remaining && ` · Kalan: ${card.remaining}`}
        </p>
      </div>

      <WorkProgress summary={card.summary} label={card.what} />

      {/* Öğretmenin geri gönderdiği iş: "ret" değil "tekrar bak". */}
      {card.returned.map(r => (
        <div key={`${r.what}:${r.note}`} className="flex gap-2 rounded-md border border-warning-border bg-warning-subtle px-3 py-2 text-sm text-warning-foreground">
          <Undo2 className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-medium">Tekrar bak: {r.what}</p>
            {r.note && <p className="mt-0.5">{r.note}</p>}
          </div>
        </div>
      ))}

      {card.pending.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <Button
            className="max-sm:h-11 max-sm:w-full"
            disabled={isPending}
            onClick={() => finish(card.pending)}
            aria-label={`${finishAll}: ${describeItems(card.pending, card.trackingMode)}`}
          >
            {isPending ? <Loader2 className="animate-spin" /> : <Check />}
            {finishAll}
          </Button>

          <FocusStart work={focusWork(card.bookTitle, [card.what])} className="text-muted-foreground max-sm:h-11" />

          {card.upTo && (
            <form
              className="flex items-center gap-2 max-sm:w-full"
              onSubmit={e => {
                e.preventDefault()
                if (selection.length > 0) finish(selection)
              }}
            >
              <label htmlFor={upToId} className="shrink-0 text-sm text-muted-foreground">
                {upToLabel(card.trackingMode)}
              </label>
              {card.upTo === 'number' ? (
                <Input
                  id={upToId}
                  inputMode="numeric"
                  autoComplete="off"
                  value={upTo}
                  onChange={e => setUpTo(e.target.value.replace(/\D/g, ''))}
                  aria-describedby={`${upToId}-sonuc`}
                  className="w-20 max-sm:h-11 max-sm:flex-1"
                />
              ) : (
                <div className="min-w-0 max-sm:flex-1">
                  <NativeSelect
                    id={upToId}
                    value={upTo}
                    onChange={e => setUpTo(e.target.value)}
                    aria-describedby={`${upToId}-sonuc`}
                    className="max-sm:h-11 sm:max-w-56"
                  >
                    <option value="">Seç</option>
                    {card.pending.map(i => (
                      <option key={i.id} value={i.id}>
                        {describeItem(i, card.trackingMode)}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              )}
              <Button type="submit" variant="outline" className="max-sm:h-11" disabled={isPending || selection.length === 0}>
                Bitirdim
              </Button>
            </form>
          )}
          {/* Yazılan sayının neyi göndereceği, göndermeden önce görünür. */}
          {card.upTo && (
            <p id={`${upToId}-sonuc`} aria-live="polite" className="w-full text-xs text-muted-foreground empty:hidden">
              {upTo === ''
                ? null
                : selection.length > 0
                  ? `Gönderilecek: ${describeItems(selection, card.trackingMode)} · ${count(selection.length)}`
                  : 'Buraya kadar kalan çalışma yok.'}
            </p>
          )}
        </div>
      )}

      <div className="-ml-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        {card.items.length > 1 && (
          <Button variant="ghost" size="sm" className="touch-target text-muted-foreground" aria-expanded={open} onClick={() => setOpen(v => !v)}>
            {open ? <ChevronDown /> : <ChevronRight />}
            {open ? 'Gizle' : 'Tek tek göster'}
          </Button>
        )}
        {card.submitted.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            className="touch-target text-muted-foreground"
            disabled={isPending}
            onClick={() => startTransition(() => runUndo(card.submitted.map(i => i.id)))}
          >
            <RotateCcw />
            Geri al ({count(card.submitted.length)})
          </Button>
        )}
        {/* HATA DEFTERİ (161): kitap seçili açılır; satır başına değil, iş bitince bir kez (O7). */}
        {card.pending.length === 0 && card.submitted.length > 0 && card.bookId && (
          <Link
            href={`/student/hata-defteri/yeni?kitap=${card.bookId}`}
            className="touch-target px-2.5 py-1 font-medium text-primary hover:underline"
          >
            Yanlışlarını deftere ekle
          </Link>
        )}
      </div>

      {open && (
        <ul className="divide-y rounded-md border">
          {card.items.map(item => (
            <ItemRow
              key={item.id}
              item={item}
              mode={card.trackingMode}
              busy={isPending}
              onFinish={() => finish([item])}
              onUndo={() => startTransition(() => runUndo([item.id]))}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

// Onaylanan çalışmada düğme yok (R7-06.04): geri almak öğretmenin kararı.
// Kural RPC'de de yazılı (097).
function ItemRow({
  item,
  mode,
  busy,
  onFinish,
  onUndo,
}: {
  item: StudentHomeworkItem
  mode: string
  busy: boolean
  onFinish: () => void
  onUndo: () => void
}) {
  const name = item.book_tests?.title || describeItem(item, mode)
  const approved = item.status === 'completed'
  const submitted = item.status === 'pending_approval'

  return (
    <li className="flex min-h-11 items-center gap-3 px-3 py-1.5 text-sm">
      {approved ? (
        <CheckCircle2 className="size-4 shrink-0 text-success" />
      ) : submitted ? (
        <Check className="size-4 shrink-0 text-success" />
      ) : (
        <Circle className="size-4 shrink-0 text-muted-foreground" />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate">{name}</p>
        <p className="truncate text-xs text-muted-foreground">{item.book_sections?.title}</p>
      </div>
      {approved || submitted ? (
        <span className="shrink-0 text-xs text-muted-foreground">
          {testStateLabel(approved ? 'completed' : 'pending_approval', 'student')}
        </span>
      ) : (
        item.rejected_at && <Badge variant="warning">Tekrar bak</Badge>
      )}
      {!approved && (
        <Button
          size="sm"
          variant={submitted ? 'ghost' : 'outline'}
          className="touch-target shrink-0"
          disabled={busy}
          onClick={submitted ? onUndo : onFinish}
          aria-label={`${submitted ? 'Geri al' : 'Bitirdim'}: ${name}`}
        >
          {submitted ? 'Geri al' : 'Bitirdim'}
        </Button>
      )}
    </li>
  )
}
