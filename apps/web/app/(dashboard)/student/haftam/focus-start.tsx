'use client'

import { useSyncExternalStore } from 'react'
import { Timer } from 'lucide-react'
import { toast } from 'sonner'
import { sameWork, type FocusWork } from '@iz/shared/focus'
import { Button } from '@/components/ui/button'
import { getFocus, getServerFocus, subscribeFocus, writeFocus } from '@/lib/focus-store'

export const useRunningFocus = () => useSyncExternalStore(subscribeFocus, getFocus, getServerFocus)

/** Kartın yanındaki "Süre tut". Aynı anda tek sayaç çalışır. */
export function FocusStart({ work, taskId, label = 'Süre tut', variant = 'ghost', className }: { work: FocusWork | null; taskId?: string; label?: string; variant?: 'ghost' | 'outline'; className?: string }) {
  const running = useRunningFocus()
  const mine = running !== null && sameWork(running.work, work)

  function start() {
    if (running) {
      toast.message('Önce süren çalışmayı bitir.')
      return
    }
    writeFocus({ id: crypto.randomUUID(), startedAt: Date.now(), work, taskId })
  }

  if (mine) {
    return (
      <span className="inline-flex h-9 items-center gap-1.5 px-2 text-sm font-medium text-primary">
        <Timer aria-hidden className="size-4" /> Süre tutuluyor
      </span>
    )
  }
  return (
    <Button type="button" variant={variant} className={className} onClick={start} aria-label={work ? `${label}: ${[work.title, work.detail].filter(Boolean).join(', ')}` : label}>
      <Timer /> {label}
    </Button>
  )
}
