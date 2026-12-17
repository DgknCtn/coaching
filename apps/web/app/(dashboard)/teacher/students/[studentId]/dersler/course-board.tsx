'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, GripVertical } from 'lucide-react'
import { cn } from '@/lib/utils'
import { saveCourseLayoutAction } from './actions'

// DERSLER · İKİ SÜTUN (Revize 3.2 S1). Kart istenen sütuna ve sıraya
// SÜRÜKLENİR; klavye ve dokunmatik için oklar. Sütun başlığı yok (TYT/AYT
// ayrımı yok). Dar ekranda tek sütun: bir soldan, bir sağdan.

export type BoardCard = { scopeId: string; name: string; summary: string }
type Col = 'left' | 'right'
type Columns = { left: BoardCard[]; right: BoardCard[] }

export function CourseBoard({ studentId, initial, base }: { studentId: string; initial: Columns; base: string }) {
  const router = useRouter()
  const [cols, setCols] = useState<Columns>(initial)
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<{ col: Col; index: number } | null>(null)
  const [, startTransition] = useTransition()

  const commit = (next: Columns) => {
    const prev = cols
    setCols(next)
    startTransition(async () => {
      const r = await saveCourseLayoutAction({ studentId, left: next.left.map((c) => c.scopeId), right: next.right.map((c) => c.scopeId) })
      if (r.error) {
        setCols(prev)
        toast.error(r.error)
        return
      }
      router.refresh()
    })
  }

  const move = (scopeId: string, to: Col, index: number) => {
    const from: Col = cols.left.some((c) => c.scopeId === scopeId) ? 'left' : 'right'
    const card = cols[from].find((c) => c.scopeId === scopeId)!
    const next: Columns = { left: cols.left.filter((c) => c.scopeId !== scopeId), right: cols.right.filter((c) => c.scopeId !== scopeId) }
    // Aynı sütunda aşağı taşırken kendi yeri çıkınca hedef bir kayar.
    const fromIndex = cols[from].findIndex((c) => c.scopeId === scopeId)
    const at = from === to && fromIndex < index ? index - 1 : index
    next[to] = [...next[to].slice(0, at), card, ...next[to].slice(at)]
    if (next.left.map((c) => c.scopeId).join() === cols.left.map((c) => c.scopeId).join() && next.right.map((c) => c.scopeId).join() === cols.right.map((c) => c.scopeId).join()) return
    commit(next)
  }

  const column = (col: Col) => (
    <ul
      aria-label={col === 'left' ? 'Sol sütun' : 'Sağ sütun'}
      className={cn('min-h-24 space-y-2 rounded-lg p-1 transition-colors', dragging && 'bg-muted/40 outline-dashed outline-1 outline-border')}
      onDragOver={(e) => {
        e.preventDefault()
        if (cols[col].length === 0) setOver({ col, index: 0 })
      }}
      onDrop={(e) => {
        e.preventDefault()
        const id = e.dataTransfer.getData('text/plain')
        if (id) move(id, col, over?.col === col ? over.index : cols[col].length)
        setDragging(null)
        setOver(null)
      }}
    >
      {cols[col].map((c, i) => (
        <li
          key={c.scopeId}
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData('text/plain', c.scopeId)
            e.dataTransfer.effectAllowed = 'move'
            setDragging(c.scopeId)
          }}
          onDragEnd={() => {
            setDragging(null)
            setOver(null)
          }}
          onDragOver={(e) => {
            e.preventDefault()
            const r = e.currentTarget.getBoundingClientRect()
            setOver({ col, index: e.clientY < r.top + r.height / 2 ? i : i + 1 })
          }}
          className={cn(
            'group flex items-stretch rounded-lg border bg-card',
            dragging === c.scopeId && 'opacity-50',
            over?.col === col && over.index === i && 'border-t-primary border-t-2',
            over?.col === col && over.index === i + 1 && i === cols[col].length - 1 && 'border-b-primary border-b-2'
          )}
        >
          <span className="flex cursor-grab items-center px-2 text-muted-foreground" aria-hidden>
            <GripVertical className="size-4" />
          </span>
          <Link href={`${base}/${c.scopeId}`} className="min-w-0 flex-1 py-3 pr-2 transition-colors hover:text-primary">
            <p className="font-medium">{c.name}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{c.summary}</p>
          </Link>
          <div className="flex flex-col justify-center gap-0.5 px-1 opacity-70 group-hover:opacity-100 sm:flex-row sm:items-center">
            <ArrowButton label={`${c.name} yukarı`} disabled={i === 0} onClick={() => move(c.scopeId, col, i - 1)} icon={<ArrowUp className="size-3.5" />} />
            <ArrowButton label={`${c.name} aşağı`} disabled={i === cols[col].length - 1} onClick={() => move(c.scopeId, col, i + 2)} icon={<ArrowDown className="size-3.5" />} />
            <ArrowButton
              label={col === 'left' ? `${c.name} sağ sütuna` : `${c.name} sol sütuna`}
              onClick={() => move(c.scopeId, col === 'left' ? 'right' : 'left', Math.min(i, cols[col === 'left' ? 'right' : 'left'].length))}
              icon={col === 'left' ? <ArrowRight className="size-3.5" /> : <ArrowLeft className="size-3.5" />}
            />
          </div>
        </li>
      ))}
    </ul>
  )

  // Dar ekran: tek sütun, bir soldan bir sağdan (sürükleme yerine oklar).
  const interleaved: { card: BoardCard; col: Col }[] = []
  for (let i = 0; i < Math.max(cols.left.length, cols.right.length); i++) {
    if (cols.left[i]) interleaved.push({ card: cols.left[i], col: 'left' })
    if (cols.right[i]) interleaved.push({ card: cols.right[i], col: 'right' })
  }

  return (
    <>
      <div className="hidden gap-3 sm:grid sm:grid-cols-2">
        {column('left')}
        {column('right')}
      </div>
      <ul className="space-y-2 sm:hidden" aria-label="Dersler">
        {interleaved.map(({ card: c, col }) => {
          const i = cols[col].findIndex((x) => x.scopeId === c.scopeId)
          return (
            <li key={c.scopeId} className="flex items-stretch rounded-lg border bg-card">
              <Link href={`${base}/${c.scopeId}`} className="min-w-0 flex-1 px-4 py-3">
                <p className="font-medium">{c.name}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {c.summary} · {col === 'left' ? 'sol' : 'sağ'}
                </p>
              </Link>
              <div className="flex items-center gap-0.5 px-1">
                <ArrowButton label={`${c.name} yukarı`} disabled={i === 0} onClick={() => move(c.scopeId, col, i - 1)} icon={<ArrowUp className="size-3.5" />} />
                <ArrowButton label={`${c.name} aşağı`} disabled={i === cols[col].length - 1} onClick={() => move(c.scopeId, col, i + 2)} icon={<ArrowDown className="size-3.5" />} />
                <ArrowButton
                  label={col === 'left' ? `${c.name} sağ sütuna` : `${c.name} sol sütuna`}
                  onClick={() => move(c.scopeId, col === 'left' ? 'right' : 'left', Math.min(i, cols[col === 'left' ? 'right' : 'left'].length))}
                  icon={col === 'left' ? <ArrowRight className="size-3.5" /> : <ArrowLeft className="size-3.5" />}
                />
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function ArrowButton({ label, icon, onClick, disabled }: { label: string; icon: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-30"
    >
      {icon}
    </button>
  )
}
