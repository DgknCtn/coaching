'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import {
  GO_SHORTCUTS,
  SEQUENCE_TIMEOUT_MS,
  isTypingTarget,
  paletteItems,
  resolveShortcut,
} from '@/lib/shortcuts'

type PaletteStudent = { id: string; fullName: string; gradeLevel: string | null }

// Öğretmen paneli klavye kısayolları ve komut paleti; kural lib/shortcuts.ts'te.
export function KeyboardShortcuts({ students = [] }: { students?: PaletteStudent[] }) {
  const router = useRouter()
  const pathname = usePathname()
  const [helpOpen, setHelpOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const pendingUntil = useRef(0)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      // Ctrl/Cmd + K yazı alanındayken de açılır (tarayıcının arama
      // çubuğu kısayolunu ezer — panelde beklenen davranış bu).
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setHelpOpen(false)
        setPaletteOpen(open => !open)
        return
      }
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
    <>
      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Klavye kısayolları</DialogTitle>
            <DialogDescription>Yazı alanındayken çalışmazlar (Ctrl K hariç).</DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <Row keys={['Ctrl', 'K']} label="Öğrenci ya da sayfa ara" />
            {GO_SHORTCUTS.map(s => (
              <Row key={s.key} keys={['g', s.key]} label={s.label} />
            ))}
            <Row keys={['n']} label="Ödev ver (öğrenci sayfasında)" />
            <Row keys={['?']} label="Bu liste" />
          </dl>
        </DialogContent>
      </Dialog>

      <Dialog open={paletteOpen} onOpenChange={setPaletteOpen}>
        <DialogContent className="gap-3 p-3 sm:max-w-md">
          <DialogTitle className="sr-only">Ara</DialogTitle>
          {paletteOpen && (
            <Palette
              students={students}
              onPick={href => {
                setPaletteOpen(false)
                router.push(href)
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

function Palette({ students, onPick }: { students: PaletteStudent[]; onPick: (href: string) => void }) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const items = useMemo(() => paletteItems(query, students), [query, students])
  const listId = 'komut-paleti-sonuclar'

  return (
    <div>
      <Input
        autoFocus
        role="combobox"
        aria-expanded
        aria-controls={listId}
        aria-activedescendant={items[active] ? `${listId}-${active}` : undefined}
        aria-label="Öğrenci ya da sayfa ara"
        placeholder="Öğrenci ya da sayfa ara…"
        value={query}
        onChange={e => {
          setQuery(e.target.value)
          setActive(0)
        }}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActive(i => Math.min(i + 1, items.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive(i => Math.max(i - 1, 0))
          } else if (e.key === 'Enter' && items[active]) {
            e.preventDefault()
            onPick(items[active].href)
          }
        }}
      />
      <ul id={listId} role="listbox" aria-label="Sonuçlar" className="mt-2 max-h-80 overflow-y-auto">
        {items.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Sonuç yok</li>}
        {items.map((item, i) => (
          <li
            key={item.href}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            onMouseEnter={() => setActive(i)}
            onClick={() => onPick(item.href)}
            className={cn(
              'flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-sm',
              i === active && 'bg-muted'
            )}
          >
            <span className="truncate">{item.label}</span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {item.kind === 'student' ? (item.hint ?? 'Öğrenci') : 'Sayfa'}
            </span>
          </li>
        ))}
      </ul>
    </div>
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
