'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Check, ChevronsUpDown, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { studentScreens } from '@/components/nav-config'

export interface SwitcherStudent {
  id: string
  fullName: string
  gradeLevel: string | null
  examType: string | null
}

// SOL MENÜDE HIZLI ÖĞRENCİ GEÇİŞİ (Revize 3.0.2 G4).
//
// 08.12'de markanın altındaki büyük öğrenci kartı menüyü kalabalıklaştırdığı
// için kaldırılmıştı; ders arasında öğrenci değiştirmek ise listeye dönüp
// aramak demek oldu. Bu sürüm menünün ÜSTÜNDE tek satır (13.12: bölümlerin
// altında aşağıda kalıyordu): ad ve sınıf Genel Bakış'a gider, ⇅ listeyi açar.
//
// GEÇİŞTE EKRAN KORUNUR: Kaynak Planı'ndan başka öğrencinin Kaynak Planı'na,
// sorgu (?sekme=, ?view=) dahil. Bir kayda ait alt sayfada (books/<id>)
// ekranın köküne düşülür: öbür öğrencide o kayıt yoktur.

/** Öğrenciye özel ekranların yolları; bunların dışındaki alt sayfa kayda aittir. */
const SCREEN_PATHS = ['dersler', 'edit', ...studentScreens.map(s => s.path)].sort((a, b) => b.length - a.length)

export function switchTarget(pathname: string, search: string, fromId: string, toId: string): string {
  const base = `/teacher/students/${fromId}`
  const rest = pathname.startsWith(base) ? pathname.slice(base.length).replace(/^\//, '') : ''
  const next = `/teacher/students/${toId}`
  if (!rest) return `${next}${search}`
  const screen = SCREEN_PATHS.find(p => rest === p || rest.startsWith(`${p}/`))
  if (!screen) return next
  return rest === screen ? `${next}/${screen}${search}` : `${next}/${screen}`
}

export function SidebarStudentSwitch({
  students,
  activeStudentId,
  onNavigate,
}: {
  students: SwitcherStudent[]
  activeStudentId: string
  /** Mobil çekmeceyi kapatmak için. */
  onNavigate?: () => void
}) {
  const router = useRouter()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const active = students.find(s => s.id === activeStudentId)

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr')
    return q ? students.filter(s => s.fullName.toLocaleLowerCase('tr').includes(q)) : students
  }, [students, query])

  if (!active) return null

  function pick(id: string) {
    setOpen(false)
    setQuery('')
    if (id === activeStudentId) return
    // Sorgu tıklama anında okunur (useSearchParams düzen bileşeninde
    // Suspense sınırı ister; menü her sayfada çizildiği için gereksiz yük).
    router.push(switchTarget(pathname, window.location.search, activeStudentId, id))
    onNavigate?.()
  }

  const overview = `/teacher/students/${activeStudentId}`
  const onOverview = pathname === overview

  const subtitle = [active.gradeLevel, active.examType].filter(Boolean).join(' · ')

  return (
    <div ref={containerRef} className="relative">
      <div
        className={cn(
          'flex items-center gap-1 rounded-lg border border-sidebar-border transition-colors',
          onOverview ? 'bg-sidebar-accent' : 'bg-sidebar-accent/40 hover:bg-sidebar-accent/70'
        )}
      >
        <Link
          href={overview}
          prefetch={false}
          aria-current={onOverview ? 'page' : undefined}
          onClick={onNavigate}
          className="flex min-w-0 flex-1 items-center gap-2.5 py-2 pl-2.5"
          title={`${active.fullName} · Genel Bakış`}
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sidebar-primary text-xs font-semibold text-sidebar-primary-foreground">
            {active.fullName.charAt(0).toLocaleUpperCase('tr')}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-sidebar-accent-foreground">{active.fullName}</span>
            <span className="block truncate text-xs text-sidebar-foreground/65">{subtitle || 'Genel Bakış'}</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setOpen(v => !v)}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label="Başka öğrenciye geç"
          title="Başka öğrenciye geç (Ctrl/Cmd+K ile de)"
          className={cn(
            'mr-1 flex size-8 shrink-0 items-center justify-center rounded-md transition-colors',
            open ? 'bg-sidebar-border text-sidebar-foreground' : 'text-sidebar-foreground/65 hover:bg-sidebar-border hover:text-sidebar-foreground'
          )}
        >
          <ChevronsUpDown className="size-4" aria-hidden />
        </button>
      </div>

      {open && (
        <div className="absolute inset-x-0 z-50 mt-1 overflow-hidden rounded-lg border border-sidebar-border bg-sidebar-accent shadow-xl shadow-black/10 dark:shadow-black/40">
          {students.length > 8 && (
            <label className="flex items-center gap-2 border-b border-sidebar-border px-2.5 py-2">
              <Search className="size-3.5 shrink-0 text-sidebar-foreground/65" aria-hidden />
              <input
                autoFocus
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && filtered[0]) pick(filtered[0].id)
                }}
                placeholder="Öğrenci ara"
                aria-label="Öğrenci ara"
                className="w-full bg-transparent text-sm text-sidebar-foreground outline-none placeholder:text-sidebar-foreground/65"
              />
            </label>
          )}
          <ul role="listbox" aria-label="Öğrenciler" className="thin-scrollbar max-h-72 overflow-y-auto py-1">
            {filtered.length === 0 && <li className="px-3 py-2 text-xs text-sidebar-foreground/65">Eşleşen öğrenci yok</li>}
            {filtered.map(s => {
              const isActive = s.id === activeStudentId
              const sub = [s.gradeLevel, s.examType].filter(Boolean).join(' · ')
              return (
                <li key={s.id} role="option" aria-selected={isActive}>
                  <button
                    type="button"
                    onClick={() => pick(s.id)}
                    className={cn(
                      'flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm transition-colors hover:bg-sidebar-border focus-visible:bg-sidebar-border focus-visible:outline-none',
                      isActive ? 'text-sidebar-accent-foreground' : 'text-sidebar-foreground/80'
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{s.fullName}</span>
                      {sub && <span className="block truncate text-xs text-sidebar-foreground/65">{sub}</span>}
                    </span>
                    {isActive && <Check className="size-3.5 shrink-0 text-sidebar-primary" aria-hidden />}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
