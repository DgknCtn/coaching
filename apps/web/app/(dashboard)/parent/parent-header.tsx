'use client'

import { useTransition } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { LogOut } from 'lucide-react'
import { logoutAction } from '@/app/(auth)/actions'
import { BrandMark } from '@/components/shared/brand-mark'
import { ThemeToggle } from '@/components/shared/theme-toggle'
import { WorkspaceSwitcher, type WorkspaceOption } from '@/components/shared/workspace-switcher'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

/**
 * VELİ ÜST ÇUBUĞU (web-ux-plan V6). Velinin tek ekranı var; boş bir sol menü
 * ekranın altıda birini kaplıyordu. Burada yalnız gereken üç şey durur:
 * marka, çocuk seçici (birden çok çocukta) ve hesap.
 */
export function ParentHeader({
  userName,
  students,
  workspaces,
  activeWorkspaceId,
}: {
  userName: string
  students: { id: string; name: string }[]
  workspaces: WorkspaceOption[]
  activeWorkspaceId: string
}) {
  const pathname = usePathname()
  const params = useSearchParams()
  const [isPending, startTransition] = useTransition()
  const fromPath = pathname.match(/^\/parent\/students\/([^/]+)/)?.[1]
  const wanted = fromPath ?? params.get('student')
  const active = students.find(s => s.id === wanted)?.id ?? students[0]?.id

  return (
    <header className="border-b bg-sidebar text-sidebar-foreground print:hidden">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-4 gap-y-2 px-6 py-3 md:px-8">
        <Link href="/parent" aria-label="Özet" className="shrink-0">
          <BrandMark size={32} />
        </Link>

        {students.length > 1 && (
          <nav aria-label="Çocuk seçimi" className="order-last flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto">
            {students.map(s => (
              <Link
                key={s.id}
                href={`/parent?student=${s.id}`}
                aria-current={s.id === active ? 'page' : undefined}
                className={cn(
                  'shrink-0 rounded-full px-3 py-1.5 text-sm transition-colors max-sm:py-2.5',
                  s.id === active ? 'bg-primary font-medium text-primary-foreground' : 'hover:bg-sidebar-accent'
                )}
              >
                {s.name}
              </Link>
            ))}
          </nav>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-1">
          {workspaces.length > 1 && <WorkspaceSwitcher workspaces={workspaces} activeId={activeWorkspaceId} currentPanel="parent" compact />}
          <ThemeToggle variant="sidebar" className="w-auto px-2" />
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Hesap menüsü"
              className="flex size-9 items-center justify-center rounded-full bg-sidebar-accent text-sm font-medium max-sm:size-11"
            >
              {userName.charAt(0).toLocaleUpperCase('tr-TR')}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel>
                <span className="block truncate">{userName}</span>
                <span className="block text-xs font-normal text-muted-foreground">Veli</span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled={isPending} onClick={() => startTransition(async () => void (await logoutAction()))}>
                <LogOut className="size-4 shrink-0" />
                Çıkış yap
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  )
}
