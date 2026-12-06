'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { GO_SHORTCUTS, SEQUENCE_TIMEOUT_MS, isTypingTarget, resolveShortcut } from '@/lib/shortcuts'

// Öğretmen paneli klavye kısayolları; kural lib/shortcuts.ts'te.
export function KeyboardShortcuts() {
  const router = useRouter()
  const pathname = usePathname()
  const [helpOpen, setHelpOpen] = useState(false)
  const pendingUntil = useRef(0)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if (isTypingTarget(document.activeElement as HTMLElement | null)) return
      // Açık bir diyalog ya da menü varken sayfa değiştirme.
      if (!helpOpen && document.querySelector('[role="dialog"], [role="menu"]')) return

      const pendingG = Date.now() < pendingUntil.current
      pendingUntil.current = 0
      const action = resolveShortcut(e.key, pendingG, pathname)
      if (!action) return
      e.preventDefault()
      if (action.kind === 'pending') pendingUntil.current = Date.now() + SEQUENCE_TIMEOUT_MS
      else if (action.kind === 'help') setHelpOpen(true)
      else {
        setHelpOpen(false)
        router.push(action.href)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [router, pathname, helpOpen])

  return (
    <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Klavye kısayolları</DialogTitle>
          <DialogDescription>Yazı alanındayken çalışmazlar.</DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {GO_SHORTCUTS.map(s => (
            <Row key={s.key} keys={['g', s.key]} label={s.label} />
          ))}
          <Row keys={['n']} label="Ödev ver (öğrenci sayfasında)" />
          <Row keys={['?']} label="Bu liste" />
        </dl>
      </DialogContent>
    </Dialog>
  )
}

function Row({ keys, label }: { keys: string[]; label: string }) {
  return (
    <>
      <dt className="flex gap-1">
        {keys.map(k => (
          <kbd key={k} className="min-w-6 rounded border bg-muted px-1.5 py-0.5 text-center font-mono text-xs">
            {k}
          </kbd>
        ))}
      </dt>
      <dd className="text-muted-foreground">{label}</dd>
    </>
  )
}
