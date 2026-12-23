'use client'

import { useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { Check, CheckCircle2, Loader2, RotateCcw, Undo2, X } from 'lucide-react'
import { subjectColors } from '@iz/shared/design-tokens'
import { subjectTone } from '@iz/shared/subject-tone'
import type { HaftamView } from '@iz/shared/loaders/haftam'
import { countWork, dayCount, dayItems, unplannedItems, type DayItems } from '@iz/shared/week-day'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import type { HaftamCard, HaftamDay } from '@/lib/haftam'
import { todayDateString } from '@/lib/homework-status'
import { cn } from '@/lib/utils'
import { focusWork } from '@iz/shared/focus'
import { DayNote } from './day-note'
import { FocusStart } from './focus-start'
import { PersonalItems } from './personal-items'
import { TaskCard } from './task-card'
import { useWork } from './use-work'
import { NoteEditor } from './work-card'

// SEÇİLİ GÜN (web-ux-plan §2.5 O3, O4, O7): yalnız o günün işi, ilk açık iş
// büyük, bitenler yeşil onayla altta. Mobil Haftam ile aynı sıra ve kural
// (@iz/shared/week-day).

const WEEKDAY = ['', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'] as const
export const dayName = (day: Pick<HaftamDay, 'date' | 'weekday'>, today: string) => (day.date === today ? 'Bugün' : WEEKDAY[day.weekday])

export function DayView({ view, day }: { view: HaftamView; day: HaftamDay }) {
  // Hata ekleme, iş bitince bir kez sorulur (O7).
  const [asked, setAsked] = useState<HaftamCard | null>(null)
  const isToday = day.date === view.today
  const own = dayItems(view, day.date)
  const count = dayCount(own)
  const unplanned = unplannedItems(view)
  const suggest = isToday && day.cards.length + (day.tasks?.length ?? 0) === 0 && countWork(unplanned) > 0
  const items: DayItems = suggest
    ? { ...own, open: { cards: unplanned.cards.slice(0, 1), tasks: unplanned.cards.length > 0 ? [] : unplanned.tasks.slice(0, 1) } }
    : own
  const line = suggest
    ? 'Bugüne iş koymadın. Sıradaki işin bu:'
    : count.total > 0
      ? null
      : day.date < view.today
        ? 'Bu günde planlı çalışman yoktu.'
        : isToday
          ? 'Bugün için planlı çalışman yok.'
          : 'Bu güne henüz çalışma koymadın.'
  // Geri alınınca ya da yalnız bir kısmı bitince sorulmaz.
  const sent = new Set([...view.days.flatMap(d => d.cards), ...view.unplanned].flatMap(c => c.works.filter(w => w.submitted).map(w => w.id)))
  const ask = asked && asked.works.every(w => sent.has(w.id)) ? asked : null
  const task = (t: (typeof items.open.tasks)[number]) => (
    <TaskCard key={t.id} task={t} days={view.days} today={view.today} currentFlowId={view.flowId} roomy />
  )

  return (
    <section data-gun={day.date} aria-labelledby="gun-basligi" className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="gun-basligi" className="text-lg font-semibold">
          {dayName(day, view.today)}
        </h2>
        {!suggest && count.total > 0 && (
          <p className="text-sm tabular-nums text-muted-foreground" aria-label={`${count.total} çalışma, ${count.done} tamam`}>
            {`${count.done}/${count.total}`}
          </p>
        )}
      </div>
      {line && <p className="text-sm text-muted-foreground">{line}</p>}
      {ask && <AskMistake card={ask} onClose={() => setAsked(null)} />}
      {items.open.cards.map((c, i) => (
        <DayWork key={c.key} card={c} now={i === 0} days={view.days} today={view.today} onDone={() => setAsked(c)} />
      ))}
      {items.open.tasks.map(task)}
      {items.done.cards.map(c => (
        <DayWork key={c.key} card={c} days={view.days} today={view.today} />
      ))}
      {items.done.tasks.map(task)}
      <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
        <DayNote key={`n${day.date}`} date={day.date} note={day.dayNote} />
        <PersonalItems key={`p${day.date}`} date={day.date} items={day.personalItems} />
      </div>
    </section>
  )
}

function DayWork({ card, now, days, today, onDone }: { card: HaftamCard; now?: boolean; days: HaftamDay[]; today: string; onDone?: () => void }) {
  const work = useWork(card, onDone)
  const detail = [card.sectionTitle, card.unitLabel].filter(Boolean).join(' · ')
  const returnedNote = card.works.find(w => w.teacherNote)?.teacherNote
  const tone = subjectTone(card.subject)
  const stripe = { '--ton': subjectColors.light[tone], '--ton-koyu': subjectColors.dark[tone] } as CSSProperties

  return (
    <div
      style={stripe}
      className={cn(
        'relative overflow-hidden rounded-[20px] border bg-card pl-5 pr-4',
        'before:absolute before:inset-y-0 before:left-0 before:w-[5px] before:bg-(--ton) dark:before:bg-(--ton-koyu)',
        now ? 'py-5' : 'py-3.5'
      )}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-48">
          <p className={cn('font-semibold', now ? 'text-lg' : 'text-sm')}>{card.bookTitle}</p>
          <p className="text-sm text-muted-foreground">{detail}</p>
          {card.lateAdded && !card.submitted && <p className="mt-1 text-xs text-muted-foreground">Hafta ortasında eklendi</p>}
        </div>
        {card.submitted ? (
          <div className="flex items-center gap-1">
            <p className="flex items-center gap-1.5 text-sm font-medium text-success-foreground">
              <CheckCircle2 aria-hidden className="size-5 text-success" />
              {card.approved ? 'Öğretmenin onayladı' : 'Bitti'}
            </p>
            {/* Onaylanan iş geri alınamaz (097). */}
            {!card.approved && (
              <Button variant="ghost" size="sm" className="touch-target text-muted-foreground" disabled={work.isPending} onClick={work.undo} aria-label={`Geri al: ${card.bookTitle}, ${detail}`}>
                <RotateCcw /> Geri al
              </Button>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
          <FocusStart work={focusWork(card.bookTitle, [card.sectionTitle, card.unitLabel])} className="h-11 text-muted-foreground" />
          <Button
            variant={now ? 'default' : 'outline'}
            className={cn('h-11', now && 'max-sm:flex-1')}
            disabled={work.isPending}
            onClick={() => work.finish()}
            aria-label={`Bitirdim: ${card.bookTitle}, ${detail}`}
          >
            {work.isPending ? <Loader2 className="animate-spin" /> : <Check />}
            Bitirdim
          </Button>
          </div>
        )}
      </div>

      {card.hasReturned && (
        <div className="mt-3 flex gap-2 rounded-xl border border-warning-border bg-warning-subtle p-3 text-sm text-warning-foreground">
          <Undo2 aria-hidden className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-medium">Tekrar bak</p>
            {returnedNote && <p className="mt-0.5">{returnedNote}</p>}
          </div>
        </div>
      )}

      {!card.submitted && <WorkOptions card={card} days={days} today={today} work={work} />}
    </div>
  )
}

/** İkincil işlemler: bir kısmını bitirme, çalışılan gün, güne koyma, not. */
function WorkOptions({ card, days, today, work }: { card: HaftamCard; days: HaftamDay[]; today: string; work: ReturnType<typeof useWork> }) {
  const left = card.works.filter(w => !w.submitted)
  const [upTo, setUpTo] = useState('')
  const [studiedOn, setStudiedOn] = useState(todayDateString())
  const [noteOpen, setNoteOpen] = useState(false)
  const single = card.works.length === 1 ? card.works[0] : null
  const planned = card.works[0]?.plannedForDate ?? ''
  const label = `${card.bookTitle}, ${card.unitLabel}`
  const chosen = left.slice(0, left.findIndex(w => w.id === upTo) + 1).map(w => w.id)

  return (
    <details className="group -mb-1 mt-1">
      <summary className="touch-target -ml-1 inline-flex min-h-9 cursor-pointer list-none items-center rounded-md px-1 text-sm text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
        Ayrıntı
      </summary>
      <div className="mt-2 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        {left.length > 1 && (
          <div className="space-y-1.5">
            <label htmlFor={`${left[0].id}-kadar`}>Şuraya kadar bitirdim</label>
            <div className="flex gap-2">
              <NativeSelect id={`${left[0].id}-kadar`} value={upTo} onChange={e => setUpTo(e.target.value)} className="h-11">
                <option value="">Seç</option>
                {left.map(w => (
                  <option key={w.id} value={w.id}>
                    {w.testTitle}
                  </option>
                ))}
              </NativeSelect>
              <Button variant="outline" className="h-11" disabled={work.isPending || chosen.length === 0} onClick={() => work.finish(chosen, studiedOn)}>
                Bitirdim
              </Button>
            </div>
          </div>
        )}
        <label className="space-y-1.5">
          <span className="block">Güne koy</span>
          <NativeSelect value={planned} disabled={work.isPending} aria-label={`${label} için gün seç`} onChange={e => work.move(e.target.value)} className="h-11">
            <option value="">Gün seçilmedi</option>
            {days
              .filter(d => d.date >= today || d.date === planned)
              .map(d => (
                <option key={d.date} value={d.date}>
                  {dayName(d, today)}
                </option>
              ))}
          </NativeSelect>
        </label>
        <div className="space-y-1.5">
          <label htmlFor={`${left[0].id}-gun`}>Başka gün çalıştıysan</label>
          <div className="flex gap-2">
            <Input id={`${left[0].id}-gun`} type="date" value={studiedOn} max={todayDateString()} onChange={e => setStudiedOn(e.target.value)} className="h-11" />
            <Button variant="outline" className="h-11" disabled={work.isPending || !studiedOn} onClick={() => work.finish(undefined, studiedOn)} aria-label={`O gün bitirdim: ${label}`}>
              O gün bitirdim
            </Button>
          </div>
        </div>
        {single && (
          <div className="space-y-1.5">
            <p>Notun</p>
            {noteOpen ? (
              <NoteEditor
                initial={single.note ?? ''}
                onSave={text => {
                  setNoteOpen(false)
                  work.saveNote(text)
                }}
                onCancel={() => setNoteOpen(false)}
              />
            ) : (
              <Button variant="outline" className="h-auto min-h-11 w-full justify-start whitespace-normal text-left font-normal" onClick={() => setNoteOpen(true)}>
                {single.note || 'Not ekle'}
              </Button>
            )}
          </div>
        )}
      </div>
    </details>
  )
}

function AskMistake({ card, onClose }: { card: HaftamCard; onClose: () => void }) {
  const book = card.works[0]?.bookId
  return (
    <div role="status" className="flex items-center gap-2 rounded-[20px] border border-success-border bg-success-subtle py-2 pl-4 pr-2 text-sm text-success-foreground">
      <p className="min-w-0 flex-1">
        {card.bookTitle} bitti. Yanlışın oldu mu?{' '}
        <Link href={`/student/hata-defteri/yeni${book ? `?kitap=${book}` : ''}`} className="font-medium underline underline-offset-4">
          Hata Defterine ekle
        </Link>
      </p>
      <Button variant="ghost" size="icon" className="size-11 shrink-0" onClick={onClose} aria-label="Kapat">
        <X />
      </Button>
    </div>
  )
}
