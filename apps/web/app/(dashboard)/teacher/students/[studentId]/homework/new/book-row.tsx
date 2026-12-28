'use client'

import { useLayoutEffect, useRef, useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Check, ChevronDown, Loader2, Plus, Search } from 'lucide-react'
import { BookPlanInline } from '@/components/shared/book-plan-strip'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { nextUnit, type BookMapBook } from '@/lib/book-map'
import { shortBookTitles, suggestedPoolBooks, visibleBooks } from '@/lib/book-row'
import { filterPoolBooks, suggestScopeForBook } from '@/lib/homework-defaults'
import { resolvePlanScope } from '@/lib/plan-scope'
import { actionToast } from '@/lib/undo-toast'
import { formatUnitCount, unitLabel } from '@/lib/unit-labels'
import { cn } from '@/lib/utils'
import { assignBookAction } from '../../../actions'
import { setStudentBookPlanAction } from '../../books/[bookId]/target-actions'

/** Öğrencinin beklemedeki kitabı: "+" penceresinden tek tıkla Aktif olur. */
export interface PendingBook {
  assignmentId: string
  bookId: string
  title: string
}

export interface PoolBook {
  id: string
  title: string
  subject: string | null
  levelExam: string | null
  publisher: string | null
}

export interface PickerScope {
  id: string
  name: string
  subject: string | null
  levelExam: string | null
}

const OTHER = 'Diğer'
const subjectOf = (b: { subject: string | null }) => b.subject ?? OTHER

/**
 * KİTAP SATIRI (Revize 4.0, madde 8-10): ders, o dersin kitapları ve açık
 * kitabın ilerlemesi tek satırda. Yalnız öğrencinin kendi kitapları durur;
 * yeni kitap sondaki "+" ile ayrı pencereden atanır.
 */
export function BookRow({
  studentId,
  grade,
  books,
  activeBook,
  recentBookIds,
  onSelect,
  onAssigned,
  pendingBooks,
  poolBooks,
  scopes,
}: {
  studentId: string
  grade: string | null
  books: BookMapBook[]
  activeBook: BookMapBook | null
  recentBookIds: string[]
  onSelect: (bookId: string) => void
  /** Yeni kitap atandı: "daha önce yapılan var mı?" sorulur. */
  onAssigned: (bookId: string) => void
  pendingBooks: PendingBook[]
  poolBooks: PoolBook[]
  scopes: PickerScope[]
}) {
  const [adding, setAdding] = useState(false)
  // Yeni kitabın adresi, kitap listeye GELİNCE yazılır: işlem yanıtı yoldayken
  // adresi değiştirmek o yanıtı iptal ettiriyor, kitap ekrana geç geliyordu.
  const [arriving, setArriving] = useState<string | null>(null)
  const arrived = arriving !== null && books.some(b => b.bookId === arriving)
  useEffect(() => {
    if (!arrived) return
    window.history.replaceState(null, '', `/teacher/students/${studentId}/homework/new?book=${arriving}`)
    setArriving(null)
  }, [arrived, arriving, studentId])
  const subjects = [...new Set(books.map(subjectOf))]
  const subject = activeBook ? subjectOf(activeBook) : null
  const mine = books.filter(b => subjectOf(b) === subject)
  const short = shortBookTitles(mine)
  const { shown, hidden } = visibleBooks(mine, recentBookIds, activeBook?.bookId ?? null)
  const scope = activeBook ? resolvePlanScope(activeBook) : null
  const next = activeBook ? nextUnit(activeBook) : null

  // Seçim çubuğu bu satırın hemen altında sabit kalır (Revize 4.1 D3); satırın
  // boyu kitap sayısına göre değiştiği için ölçülür.
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = box.current
    const column = el?.parentElement
    if (!el || !column) return
    const measure = () => column.style.setProperty('--book-row-h', `${el.offsetHeight}px`)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  function changeSubject(to: string) {
    const list = books.filter(b => subjectOf(b) === to)
    const recent = recentBookIds.find(id => list.some(b => b.bookId === id))
    onSelect(recent ?? list[0].bookId)
  }

  return (
    <div ref={box} className="sticky top-0 z-30 bg-background pb-2 max-md:top-14">
    <section aria-label="Kitap ve ilerleme" className="rounded-xl border bg-card px-3 py-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex min-w-0 items-center gap-1 max-md:w-full md:flex-wrap">
          {subjects.length > 1 && (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button size="sm" variant="ghost" className="font-semibold max-md:h-11" />} aria-label={`Ders: ${subject}`}>
                {subject}
                <ChevronDown />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-52">
                {subjects.map(s => (
                  <DropdownMenuItem key={s} onClick={() => changeSubject(s)}>
                    <Check className={cn('size-4 shrink-0', s !== subject && 'invisible')} />
                    {s}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <div role="group" aria-label="Kitaplar" className="flex min-w-0 items-center gap-1 max-md:flex-1 max-md:overflow-x-auto md:flex-wrap">
            {shown.map(b => (
              <button
                key={b.bookId}
                type="button"
                title={[b.title, b.publisher, b.levelExam].filter(Boolean).join(' · ')}
                aria-pressed={b.bookId === activeBook?.bookId}
                onClick={() => onSelect(b.bookId)}
                className={cn(
                  'shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-sm transition-colors max-md:py-2.5',
                  b.bookId === activeBook?.bookId ? 'bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
              >
                {short.get(b.bookId)}
              </button>
            ))}
            {hidden.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button size="sm" variant="ghost" className="text-muted-foreground max-md:h-11" />}>+{hidden.length} kitap</DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-72">
                  {hidden.map(b => (
                    <DropdownMenuItem key={b.bookId} onClick={() => onSelect(b.bookId)}>
                      {b.title}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <Button size="icon-xs" variant="outline" aria-label="Kitap ekle" title="Kitap ekle" onClick={() => setAdding(true)} className="shrink-0 max-md:size-11">
              <Plus />
            </Button>
          </div>
        </div>
        {activeBook && scope && (
          <BookPlanInline
            title={activeBook.title}
            startDate={scope.startDate}
            targetEndDate={scope.targetEndDate}
            totalUnits={scope.totalUnits}
            completedUnits={scope.completedUnits}
            previouslyCompleted={scope.previousUnits}
            trackingMode={activeBook.trackingMode}
          />
        )}
      </div>
      {activeBook && scope && (
        <p className="mt-1 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{formatUnitCount(scope.totalUnits - scope.completedUnits, activeBook.trackingMode)} kaldı</span>
          {next && ` · Sırada: ${next.sectionTitle}, ${unitLabel(activeBook.trackingMode)} ${next.number}`}
        </p>
      )}
      {adding && (
        <AddBookDialog
          studentId={studentId}
          grade={grade}
          subject={activeBook?.subject ?? null}
          pendingBooks={pendingBooks}
          poolBooks={poolBooks}
          scopes={scopes}
          onClose={() => setAdding(false)}
          onOpen={id => {
            onSelect(id)
            setArriving(id)
          }}
          onAssigned={onAssigned}
        />
      )}
    </section>
    </div>
  )
}

/** Havuzdan ata: ilk liste öğrencinin sınıfı ve seçili ders, gerisi aramayla. */
function AddBookDialog({
  studentId,
  grade,
  subject,
  pendingBooks,
  poolBooks,
  scopes,
  onClose,
  onOpen,
  onAssigned,
}: {
  studentId: string
  grade: string | null
  subject: string | null
  pendingBooks: PendingBook[]
  poolBooks: PoolBook[]
  scopes: PickerScope[]
  onClose: () => void
  onOpen: (bookId: string) => void
  onAssigned: (bookId: string) => void
}) {
  const router = useRouter()
  // useTransition DEĞİL: pencere işlem bitmeden kapandığında React, sunucudan
  // gelen sayfayı bir sonraki güncellemeye (bildirimin kapanmasına) dek bekletiyordu.
  const [isPending, setPending] = useState(false)
  async function run(work: () => Promise<void>) {
    setPending(true)
    try {
      await work()
    } catch {
      toast.error('İşlem tamamlanamadı. Lütfen tekrar deneyin.')
    } finally {
      setPending(false)
    }
  }
  const [query, setQuery] = useState('')
  const [pick, setPick] = useState<PoolBook | null>(null)
  const [scopeId, setScopeId] = useState('')
  const searching = query.trim() !== ''
  const list = searching ? filterPoolBooks(poolBooks, query) : suggestedPoolBooks(poolBooks, grade, subject)
  const suggested = pick ? suggestScopeForBook(pick, scopes) : null

  function open(bookId: string, fresh: boolean) {
    onOpen(bookId)
    if (fresh) onAssigned(bookId)
    onClose()
  }

  function activate(book: PendingBook) {
    void run(async () => {
      const r = await setStudentBookPlanAction(studentId, book.bookId, book.assignmentId, { status: 'active' })
      if (r.error) {
        toast.error(r.error)
        return
      }
      toast.success(`${book.title} Aktif yapıldı.`)
      open(book.bookId, false)
    })
  }

  function assign(book: PoolBook) {
    void run(async () => {
      const r = await assignBookAction(studentId, book.id, scopeId || null, 'active')
      if (r.error && !r.assignmentId) {
        toast.error(r.error)
        return
      }
      if (r.error) toast.warning(r.error)
      else actionToast(`${book.title} atandı ve Aktif yapıldı.`, studentId, r.undoId, () => router.refresh())
      open(book.id, true)
    })
  }

  return (
    <Dialog open onOpenChange={o => !o && !isPending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Kitap ekle</DialogTitle>
          <DialogDescription>
            {searching ? `${list.length} kitap bulundu.` : 'Öğrencinin sınıfına ve derse uyan kitaplar. Diğerleri için arayın.'}
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Havuzda kitap ara"
            placeholder="Havuzda ara: kitap, yayın, sınıf"
            className="pl-8"
            value={query}
            onChange={e => {
              setQuery(e.target.value)
              setPick(null)
            }}
            disabled={isPending}
          />
        </div>

        <ul className="max-h-72 divide-y overflow-y-auto rounded-md border">
          {!searching &&
            pendingBooks.map(b => (
              <li key={b.assignmentId} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="min-w-0">
                  {b.title} <span className="text-xs text-muted-foreground">beklemede</span>
                </span>
                <Button size="xs" variant="outline" disabled={isPending} onClick={() => activate(b)}>
                  Aktif et
                </Button>
              </li>
            ))}
          {list.map(b => (
            <li key={b.id}>
              <button
                type="button"
                aria-pressed={pick?.id === b.id}
                disabled={isPending}
                onClick={() => {
                  setPick(b)
                  setScopeId(suggestScopeForBook(b, scopes) ?? '')
                }}
                className={cn('w-full px-3 py-2 text-left text-sm transition-colors hover:bg-muted', pick?.id === b.id && 'bg-primary/10')}
              >
                {b.title}
                <span className="block text-xs text-muted-foreground">{[b.publisher, b.subject, b.levelExam].filter(Boolean).join(' · ')}</span>
              </button>
            </li>
          ))}
          {list.length === 0 && (searching || pendingBooks.length === 0) && (
            <li className="px-3 py-4 text-xs text-muted-foreground">
              {searching ? 'Havuzda eşleşen kitap yok.' : 'Havuzda atanabilir kitap yok.'}{' '}
              <Link href={`/teacher/students/${studentId}?sekme=kitaplar`} className="text-primary underline underline-offset-2">
                Kaynaklar&apos;a git
              </Link>
            </li>
          )}
        </ul>

        {pick && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-xs">
            <span className="min-w-0">
              <strong className="font-medium">{pick.title}</strong> bu öğrenciye atanacak.
            </span>
            <Label htmlFor="pickScope" className="text-xs text-muted-foreground">
              Ders/Kapsam
            </Label>
            <NativeSelect id="pickScope" value={scopeId} onChange={e => setScopeId(e.target.value)} disabled={isPending} className="max-w-[14rem]">
              <option value="">Alan seçilmedi</option>
              {scopes.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.id === suggested ? ' (öneri)' : ''}
                </option>
              ))}
            </NativeSelect>
            <Button size="sm" disabled={isPending} onClick={() => assign(pick)} className="ml-auto">
              {isPending && <Loader2 className="animate-spin" />}
              Ata ve aç
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
