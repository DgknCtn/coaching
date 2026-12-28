'use client'

import { useId, useRef, useState, useTransition, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { Check, Loader2, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import type { ApprovalGroup } from '@iz/shared/loaders/teacher-approvals'
import { BulkItemDrawer } from '@/components/shared/bulk-item-drawer'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { overdueDays } from '@/lib/homework-status'
import { formatRelativeTime } from '@/lib/student-attention'
import { studiedDay, studiedDayLabel } from '@/lib/studied-day'
import { isTypingTarget } from '@/lib/shortcuts'
import { actionToast } from '@/lib/undo-toast'
import { formatUnitCount } from '@/lib/unit-labels'
import { Initial } from './student-updates'
import { approveItemsAction, returnItemsAction } from './students/[studentId]/homework-actions'

// ÖĞRENCİNİN İŞİ TEK SATIRDA (web-ux-plan C4, G2): "Sinir Sistemi, sayfa
// 2–10 · 9 sayfa". Görevler ve öğrenci sayfası aynı satırı kullanır; istisna
// çıkarmak isteyen "Tek tek seç" ile paneli açar.
export function SubmissionList({
  groups,
  mode = 'approval',
  showStudent = true,
  now,
}: {
  groups: ApprovalGroup[]
  mode?: 'approval' | 'overdue'
  /** Öğrencinin kendi sayfasında adı tekrar edilmez. */
  showStudent?: boolean
  /** Sunucudan gelir: "2 gün önce" iki tarafta aynı yazılır. */
  now: number
}) {
  const list = useRef<HTMLUListElement>(null)
  return (
    <>
    <ul ref={list} className="divide-y" onKeyDown={mode === 'approval' ? e => handleRowKey(e, list.current) : undefined}>
      {groups.map(group => (
        <Row key={group.key} group={group} mode={mode} showStudent={showStudent} now={now} />
      ))}
    </ul>
      {mode === 'approval' && (
        <p className="hidden border-t px-4 py-2 text-xs text-muted-foreground md:block">
          Satırdayken <Key>O</Key> onaylar, <Key>R</Key> geri gönderir, <Key>↑</Key> <Key>↓</Key> satır değiştirir.
        </p>
      )}
    </>
  )
}

function Key({ children }: { children: string }) {
  return <kbd className="rounded border bg-muted px-1 font-mono text-foreground">{children}</kbd>
}

/** Onay satırında: ↑ ↓ satır değiştirir, O onaylar, R geri gönderme notunu açar. */
function handleRowKey(e: KeyboardEvent, list: HTMLUListElement | null) {
  const target = e.target as HTMLElement
  if (!list || isTypingTarget(target) || e.ctrlKey || e.metaKey || e.altKey) return
  const rows = [...list.children] as HTMLElement[]
  const at = rows.findIndex(r => r.contains(target))
  const button = (row: HTMLElement | undefined, name: 'approve' | 'return') => row?.querySelector<HTMLButtonElement>(`[data-row-action="${name}"]:not(:disabled)`)
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const next = button(rows[at + (e.key === 'ArrowDown' ? 1 : -1)], 'approve')
    if (!next) return
    e.preventDefault()
    next.focus()
    return
  }
  const action = ({ o: 'approve', r: 'return' } as const)[e.key.toLowerCase() as 'o' | 'r']
  const hit = action && button(rows[at], action)
  if (!hit) return
  e.preventDefault()
  // Onaylanan satır listeden düşer; odak kaybolmasın diye sıradakine geçer.
  if (action === 'approve') (button(rows[at + 1], 'approve') ?? button(rows[at - 1], 'approve'))?.focus()
  hit.click()
}

function Row({ group, mode, showStudent, now }: { group: ApprovalGroup; mode: 'approval' | 'overdue'; showStudent: boolean; now: number }) {
  const [returning, setReturning] = useState(false)
  const [picking, setPicking] = useState(false)
  const [note, setNote] = useState('')
  const [isPending, startTransition] = useTransition()
  const noteId = useId()

  const ids = group.items.map(i => i.id)
  const target = `${group.studentName}, ${group.what}`
  const units = (n: number) => formatUnitCount(n, group.trackingMode)

  async function approve(itemIds: string[], date?: string) {
    const r = await approveItemsAction(group.studentId, itemIds, date)
    return r.error ? { error: r.error } : { message: `${group.studentName}: ${units(r.count ?? itemIds.length)} onaylandı.`, undo: { studentId: group.studentId, undoId: r.undoId } }
  }

  async function giveBack(itemIds: string[], text?: string) {
    const r = await returnItemsAction(group.studentId, itemIds, text)
    if (r.error !== undefined) return { error: r.error }
    if (r.failed > 0) return { error: `${units(r.returned)} geri gönderildi, ${units(r.failed)} gönderilemedi. Tekrar deneyin.` }
    return { message: `${group.studentName}: ${units(r.returned)} geri gönderildi.`, undo: { studentId: group.studentId, undoId: r.undoId } }
  }

  function run(action: () => Promise<{ error: string } | { error?: undefined; message: string; undo: { studentId: string; undoId?: string } }>) {
    startTransition(async () => {
      const r = await action()
      if (r.error !== undefined) toast.error(r.error)
      else actionToast(r.message, r.undo.studentId, r.undo.undoId)
    })
  }

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
      <div className="flex min-w-0 flex-1 basis-full items-start gap-3 sm:basis-64">
        {showStudent && <Initial name={group.studentName} />}
        <div className="min-w-0 space-y-0.5">
          {showStudent && (
            <Link href={`/teacher/students/${group.studentId}`} className="block text-sm font-medium break-words hover:underline">
              {group.studentName}
            </Link>
          )}
          <p className="text-sm break-words">
            {group.what}
            {group.count > 1 && (
              <>
                {' '}
                <span className="whitespace-nowrap text-muted-foreground">{`· ${units(group.count)}`}</span>
              </>
            )}
          </p>
          <p className="text-xs break-words text-muted-foreground">
            {mode === 'approval' ? (
              <>
                {group.bookTitle} ·{' '}
                <span className="whitespace-nowrap">{`${formatRelativeTime(group.submittedAt, now).toLocaleLowerCase('tr')} gönderildi`}</span>
              </>
            ) : (
              [group.bookTitle, group.batchTitle].filter(Boolean).join(' · ')
            )}
          </p>
          {mode === 'approval' && group.count > 1 && (
            <button
              type="button"
              onClick={() => setPicking(true)}
              aria-label={`Tek tek seç: ${target}`}
              className="min-h-6 text-xs font-medium text-primary hover:underline"
            >
              Tek tek seç
            </button>
          )}
        </div>
      </div>

      {mode === 'overdue' ? (
        <p className="text-sm font-medium text-destructive max-sm:pl-11">{overdueDays(group.dueDate, new Date(now))} gündür gecikiyor</p>
      ) : (
        <div className="ml-auto flex gap-2 max-sm:w-full">
          <Button
            variant="secondary"
            data-row-action="return"
            className="max-sm:h-11 max-sm:flex-1"
            disabled={isPending}
            aria-expanded={returning}
            aria-label={`${returning ? 'Vazgeç' : 'Geri gönder'}: ${target}`}
            onClick={() => setReturning(v => !v)}
          >
            {returning ? 'Vazgeç' : 'Geri gönder'}
          </Button>
          {!returning && (
            <Button
              variant="success"
              data-row-action="approve"
              className="max-sm:h-11 max-sm:flex-1"
              disabled={isPending}
              aria-label={`Onayla: ${target}`}
              onClick={() => run(() => approve(ids))}
            >
              {isPending ? <Loader2 className="animate-spin" /> : <Check />}
              Onayla
            </Button>
          )}
        </div>
      )}

      {returning && (
        <form
          className="flex basis-full flex-wrap items-end gap-2"
          onSubmit={e => {
            e.preventDefault()
            run(() => giveBack(ids, note))
          }}
        >
          <div className="min-w-0 flex-1 basis-60 space-y-1.5">
            <Label htmlFor={noteId}>
              Öğrenciye not <span className="font-normal text-muted-foreground">(isteğe bağlı)</span>
            </Label>
            <Input
              id={noteId}
              autoFocus
              maxLength={500}
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="Örn. son iki soruyu tekrar çöz"
              className="max-sm:h-11"
            />
          </div>
          <Button type="submit" variant="destructive" disabled={isPending} className="max-sm:h-11 max-sm:w-full">
            {isPending ? <Loader2 className="animate-spin" /> : <Undo2 />}
            {units(group.count)} geri gönder
          </Button>
        </form>
      )}

      {picking && (
        <BulkItemDrawer
          title={group.studentName}
          description={`${group.bookTitle} · ${group.what}`}
          items={group.items.map(item => ({
            id: item.id,
            primary: item.unitTitle ?? 'Çalışma',
            secondary: item.sectionTitle,
            meta: studiedDayLabel(studiedDay(item.studiedOn, item.submittedAt)),
          }))}
          actions={[
            {
              key: 'approve',
              label: n => `${n} çalışmayı onayla`,
              icon: Check,
              dateLabel: 'Çalışma gününü düzelt',
              run: (itemIds, _note, date) => approve(itemIds, date),
            },
            {
              key: 'return',
              label: n => `${n} çalışmayı geri gönder`,
              icon: Undo2,
              variant: 'outline',
              reasonLabel: 'Geri gönderirken öğrenciye not',
              run: giveBack,
            },
          ]}
          onClose={() => setPicking(false)}
          onDone={() => setPicking(false)}
        />
      )}
    </li>
  )
}
