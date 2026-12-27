'use client'

import { Fragment, useState, type ReactNode } from 'react'
import { AlertTriangle, Check, ChevronRight, Circle, Clock3, Hourglass, Undo2, Video } from 'lucide-react'
import { isSelectableState, printedNumber, type BookMapBook, type BookMapMode, type BookMapSection, type BookMapTest } from '@/lib/book-map'
import { SECTION_SELECT_OPTIONS, selectByState } from '@/lib/bulk-actions'
import { hasActiveSignal, signalLabel } from '@/lib/curriculum-signal'
import { isOutOfPlan, mapRows, stripSegments } from '@/lib/book-map-rows'
import { testStateLabel, type HomeworkTestState, type StatusAudience } from '@/lib/homework-status'
import { formatPercent } from '@/lib/format'
import { unitLabel, unitTitle } from '@/lib/unit-labels'
import { SectionRowMenu } from '@/components/shared/section-row-menu'
import { cn } from '@/lib/utils'

/** Durum renkleri tek yerde. Turuncu burada YOK: yalnız düğme ve seçim. */
export const STATE_STYLE: Record<HomeworkTestState, string> = {
  completed: 'bg-success-subtle text-success-foreground border-success-border',
  pending_approval: 'bg-info-subtle text-info-foreground border-info-border',
  assigned: 'bg-warning-subtle text-warning-foreground border-warning-border',
  returned: 'bg-warning-subtle text-warning-foreground border-warning-border',
  overdue: 'bg-destructive-subtle text-destructive-foreground border-destructive-border',
  // Verilmemiş = koyu çerçeveli boş kutu: verilebilecek işi gösterir.
  not_assigned: 'bg-card text-foreground border-foreground/40',
  no_test: 'bg-muted/50 text-muted-foreground/40 border-transparent',
}

export const STATE_ICON: Record<HomeworkTestState, typeof Check | null> = {
  completed: Check,
  pending_approval: Hourglass,
  assigned: Clock3,
  returned: Undo2,
  overdue: AlertTriangle,
  not_assigned: null,
  no_test: null,
}

const SELECTED_STYLE = 'border-primary bg-primary/15 text-primary ring-1 ring-primary'

const LEGEND: [HomeworkTestState, string][] = [
  ['completed', 'Yapılan'],
  ['assigned', 'Ödevde'],
  ['overdue', 'Süresi geçen'],
  ['pending_approval', 'Onay bekleyen'],
  ['not_assigned', 'Kalan'],
]

export function BookMapLegend({ className, book }: { className?: string; book?: BookMapBook }) {
  const hasSignal = !!book?.sections.some(s => hasActiveSignal(s.curriculumStatus))
  return (
    <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-1', className)}>
      {LEGEND.map(([state, label]) => (
        <span key={state} className="flex items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground">
          <span aria-hidden className={cn('size-2.5 shrink-0 rounded-[3px] border', STATE_STYLE[state])} />
          {label}
        </span>
      ))}
      {hasSignal && (
        <span className="flex items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground">
          <Circle aria-hidden className="size-2 shrink-0 fill-primary text-primary" />
          Müfredatta zamanı geldi
        </span>
      )}
    </div>
  )
}

interface Props {
  book: BookMapBook
  selectedTestIds?: Set<string>
  /** Haftalık planın sepetindekiler: kesik çerçeveyle ayrılır. */
  basketTestIds?: Set<string>
  onToggleTest?: (bookId: string, testId: string) => void
  onToggleSection?: (bookId: string, testIds: string[]) => void
  /** Shift ile tıklanınca son tıklanandan buraya kadar. */
  onSelectRange?: (bookId: string, testId: string) => void
  /** Öğrenci, veli ve kitap sayfası: seçim yok. */
  readOnly?: boolean
  audience?: StatusAudience
  mode?: BookMapMode
  /** Verilirse bölümün üç nokta menüsü çıkar (yalnız eğitmen). */
  studentId?: string
  keepActiveTopicIds?: Set<string>
  /** Harita başlığının yerinde duran sabit seçim çubuğu; yoksa düz başlık. */
  header?: ReactNode
}

const EMPTY: Set<string> = new Set()

/**
 * KİTAP HARİTASI (Revize 4.0). Her bölüm tek satır: ad, sayfa şeridi ya da test
 * kutuları, yapılan/toplam ve yüzde. Yan yana biten bölümler tek satıra
 * katlanır. Dar ekranda şerit adın altına iner; yatay kaydırma yoktur.
 */
export function BookMapGrid(props: Props) {
  const { book, header } = props
  const [open, setOpen] = useState<ReadonlySet<string>>(EMPTY)
  const toggle = (id: string) =>
    setOpen(prev => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })

  let previous: BookMapSection | null = null
  const headings = (section: BookMapSection) => {
    const newPart = !!section.partTitle && section.partTitle !== previous?.partTitle
    const newParent = !!section.parentTitle && (newPart || section.parentTitle !== previous?.parentTitle)
    previous = section
    return (
      <>
        {newPart && <p className="border-b bg-muted/60 px-3 py-1 text-xs font-medium text-muted-foreground">{section.partTitle}</p>}
        {newParent && <p className="border-b bg-muted/30 px-3 py-1 text-xs font-medium">{section.parentTitle}</p>}
      </>
    )
  }
  const sectionRow = (section: BookMapSection, nested = false) => (
    <Fragment key={section.id}>
      {headings(section)}
      <SectionRow {...props} section={section} open={open.has(section.id)} onToggleOpen={() => toggle(section.id)} nested={nested} />
    </Fragment>
  )

  return (
    <div className="@container rounded-xl border bg-card">
      {header ?? (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 border-b px-3 py-2.5">
          <h2 className="text-sm font-semibold">Kitap Haritası</h2>
          <BookMapLegend book={book} />
        </div>
      )}
      <div className="[&>*:last-child]:border-b-0">
        {mapRows(book).map(row => {
          if (row.kind === 'section') return sectionRow(row.section)
          const isOpen = open.has(row.key + ':bitti')
          return (
            <Fragment key={row.key + ':bitti'}>
              <div className={cn(ROW, 'bg-muted/30')}>
                <button type="button" aria-expanded={isOpen} onClick={() => toggle(row.key + ':bitti')} className={cn(NAME, 'hover:underline')}>
                  <Chevron open={isOpen} />
                  <span className="min-w-0">
                    <span className="font-medium">{row.sections.length} bölüm bitti</span>{' '}
                    <span className="text-xs text-muted-foreground">{row.label}</span>
                  </span>
                </button>
                <div className={STRIP}>
                  <span className={cn(SEGMENT, 'grow', STATE_STYLE.completed, hasSelected(row.sections, props.selectedTestIds) && SELECTED_STYLE)}>
                    <Check aria-hidden className="size-3 shrink-0" />
                    {row.range || `${row.done} ${unitLabel(book.trackingMode)}`}
                  </span>
                </div>
                <Stats done={row.done} total={row.done} />
              </div>
              {isOpen && row.sections.map(s => sectionRow(s, true))}
            </Fragment>
          )
        })}
      </div>
      {/* Sabit çubukta yer yoksa renk açıklaması haritanın altındadır. */}
      {header && <BookMapLegend book={book} className="border-t px-3 py-2 @min-[62rem]:hidden" />}
    </div>
  )
}

const hasSelected = (sections: BookMapSection[], selected?: Set<string>) =>
  !!selected?.size && sections.some(s => s.tests.some(t => selected.has(t.id)))

const ROW = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-b px-2 py-1.5 md:grid-cols-[minmax(9rem,14rem)_minmax(0,1fr)_auto] 2xl:grid-cols-[minmax(9rem,18rem)_minmax(0,1fr)_auto]'
const NAME = 'flex min-w-0 items-center gap-1.5 text-left text-sm'
const STRIP = 'order-last col-span-2 flex min-w-0 flex-wrap gap-0.5 pl-5 md:order-none md:col-span-1 md:pl-0'
const SEGMENT = 'inline-flex h-6 min-w-7 items-center justify-center gap-0.5 rounded border px-0.5 text-xs font-medium tabular-nums max-md:h-9'
const CLICKABLE = 'cursor-pointer transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary'

function Chevron({ open }: { open: boolean }) {
  return <ChevronRight aria-hidden className={cn('size-3.5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} />
}

function Stats({ done, total, menu }: { done: number; total: number; menu?: ReactNode }) {
  return (
    <div className="flex items-center justify-end gap-2 text-xs tabular-nums">
      <span className="min-w-12 text-right text-muted-foreground">{done}/{total}</span>
      <span className="min-w-9 text-right font-semibold">{formatPercent(total === 0 ? 0 : Math.round((done / total) * 100))}</span>
      <span className="flex w-5 justify-center">{menu}</span>
    </div>
  )
}

function SectionRow({
  book,
  section,
  open,
  onToggleOpen,
  nested,
  selectedTestIds = EMPTY,
  basketTestIds = EMPTY,
  onToggleTest,
  onToggleSection,
  onSelectRange,
  readOnly = false,
  audience = 'teacher',
  mode = 'plan',
  studentId,
  keepActiveTopicIds,
}: Props & { section: BookMapSection; open: boolean; onToggleOpen: () => void; nested: boolean }) {
  const isPage = book.trackingMode === 'page'
  const outOfPlan = isOutOfPlan(section, book)
  const active = hasActiveSignal(section.curriculumStatus)
  const signal = signalLabel(section.curriculumStatus)
  const meta = [section.groupLabel, section.themeLabel].filter(Boolean).join(' · ')
  const hasSelection = section.tests.some(t => selectedTestIds.has(t.id))
  // Salt okunur haritada açılacak bir şey yoksa ok da yok.
  const canOpen = section.tests.length > 0 && (!readOnly || isPage || !!meta || !!section.note)

  const unitBox = (unit: BookMapTest) => {
    const number = printedNumber(unit, book.trackingMode)
    const selected = selectedTestIds.has(unit.id)
    const planned = basketTestIds.has(unit.id)
    const label = `${section.title}, ${unitLabel(book.trackingMode)} ${number}: ${testStateLabel(unit.state, audience)}${planned ? ', planda' : ''}`
    const className = cn(SEGMENT, STATE_STYLE[unit.state], planned && 'border-dashed', selected && SELECTED_STYLE)
    const content = (
      <>
        {unit.state === 'completed' && <Check aria-hidden className="size-3 shrink-0" />}
        {number}
      </>
    )
    if (readOnly || !isSelectableState(unit.state, mode))
      return (
        <span key={unit.id} role="img" aria-label={label} title={label} className={className}>
          {content}
        </span>
      )
    return (
      <button
        key={unit.id}
        type="button"
        aria-pressed={selected}
        aria-label={label}
        title={label}
        className={cn(className, CLICKABLE)}
        onClick={e => (e.shiftKey && onSelectRange ? onSelectRange(book.bookId, unit.id) : onToggleTest?.(book.bookId, unit.id))}
      >
        {content}
      </button>
    )
  }

  const strip = () =>
    stripSegments(section, book.trackingMode, selectedTestIds, basketTestIds).map(segment => {
      const label = `${section.title}, ${unitLabel(book.trackingMode)} ${segment.label}: ${testStateLabel(segment.state, audience)}${segment.planned ? ', planda' : ''}`
      const className = cn(SEGMENT, STATE_STYLE[segment.state], segment.planned && 'border-dashed', segment.selected && SELECTED_STYLE)
      const style = { flexGrow: segment.units.length }
      const content = (
        <>
          {segment.state === 'completed' && <Check aria-hidden className="size-3 shrink-0" />}
          {segment.label}
        </>
      )
      if (readOnly)
        return (
          <span key={segment.units[0].id} role="img" aria-label={label} title={label} className={className} style={style}>
            {content}
          </span>
        )
      return (
        <button
          key={segment.units[0].id}
          type="button"
          aria-pressed={segment.selected}
          aria-label={label}
          title={label}
          className={cn(className, CLICKABLE)}
          style={style}
          onClick={() => onToggleSection?.(book.bookId, segment.units.map(u => u.id))}
        >
          {content}
        </button>
      )
    })

  const name = (
    <>
      {canOpen ? <Chevron open={open} /> : <span aria-hidden className="w-3.5 shrink-0" />}
      {active && (
        <span title={signal ?? undefined} className="inline-flex shrink-0">
          <Circle aria-hidden className="size-2 fill-primary text-primary" />
          <span className="sr-only">{signal}</span>
        </span>
      )}
      <span className={cn('min-w-0 break-words', active && 'font-semibold')}>
        {section.title}
        {outOfPlan && <span className="ml-1.5 text-xs font-normal text-muted-foreground">Plan dışı</span>}
      </span>
    </>
  )

  return (
    <>
      <div className={cn(ROW, nested && 'md:pl-6', hasSelection && 'bg-primary/5')}>
        <div className={cn('flex min-w-0 items-center gap-1.5', outOfPlan && 'opacity-60')}>
          {canOpen ? (
            <button type="button" aria-expanded={open} onClick={onToggleOpen} className={cn(NAME, 'hover:underline')}>
              {name}
            </button>
          ) : (
            <span className={NAME}>{name}</span>
          )}
          {section.videoUrl && (
            <a href={section.videoUrl} target="_blank" rel="noreferrer" aria-label={`${section.title}: bölüm videoları`} title="Bölüm videoları" className="shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground">
              <Video aria-hidden className="size-3.5" />
            </a>
          )}
        </div>
        <div className={cn(STRIP, outOfPlan && 'opacity-50')}>{isPage ? strip() : section.tests.filter(t => t.state !== 'no_test').map(unitBox)}</div>
        <Stats
          done={section.completedCount}
          total={section.tests.length}
          menu={
            studentId && (
              <SectionRowMenu
                studentId={studentId}
                book={book}
                section={section}
                keepActive={!!section.topicId && !!keepActiveTopicIds?.has(section.topicId)}
                className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted max-md:p-2"
              />
            )
          }
        />
      </div>
      {open && (
        <div className="space-y-2 border-b bg-muted/30 px-3 py-2.5 md:pl-7">
          {(meta || section.note) && (
            <p className="text-xs text-muted-foreground">
              {[meta, section.note].filter(Boolean).join(' · ')}
            </p>
          )}
          {!readOnly && mode === 'manage' && (
            <div className="flex flex-wrap gap-1.5">
              {SECTION_SELECT_OPTIONS.map(option => ({ option, ids: selectByState(option.kind, section.tests) }))
                .filter(({ ids }) => ids.length > 0)
                .map(({ option, ids }) => (
                  <button
                    key={option.kind}
                    type="button"
                    onClick={() => onToggleSection?.(book.bookId, ids)}
                    className="rounded-md border bg-card px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted max-md:py-2"
                  >
                    {option.shortLabel} <span className="tabular-nums">({ids.length})</span>
                  </button>
                ))}
            </div>
          )}
          {isPage && (
            <div aria-label={`${section.title}: ${unitTitle(book.trackingMode).toLocaleLowerCase('tr')}lar`} role="group" className="flex flex-wrap gap-0.5">
              {section.tests.map(unitBox)}
            </div>
          )}
        </div>
      )}
    </>
  )
}
