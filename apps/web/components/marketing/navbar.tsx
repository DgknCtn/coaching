'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Menu, X } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { BRAND } from '@/lib/brand'
import { TRIAL_CTA_LABEL } from '@/lib/plans'
import { BrandMark } from '@/components/shared/brand-mark'
import { ThemeToggle } from '@/components/shared/theme-toggle'
import { cn } from '@/lib/utils'
import { registerHref } from '@/lib/signup-source'

// "/#" öneki şart: menü başka sayfalarda da var, yalın "#fiyatlar" orada
// hiçbir yere gitmez. Liste tektir, iki menü aynı diziden çizilir.
const NAV_LINKS = [
  ['Nasıl çalışır', '/demo'],
  ['Özellikler', '/ozellikler'],
  ['Fiyat', '/#fiyatlar'],
  ['Blog', '/blog'],
] as const

export function Navbar() {
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 20)
    window.addEventListener('scroll', handler, { passive: true })
    return () => window.removeEventListener('scroll', handler)
  }, [])

  return (
    <header
      className={cn(
        'fixed top-0 inset-x-0 z-50 transition-all duration-300',
        scrolled
          ? 'border-b bg-background/90 backdrop-blur-md'
          : 'bg-transparent'
      )}
    >
      <div className="mx-auto max-w-6xl px-6">
        <div className="flex h-16 items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <BrandMark size={32} />
            <span className="text-base font-semibold tracking-tight">{BRAND.name}</span>
          </Link>

          <nav className="hidden items-center lg:flex">
            {NAV_LINKS.map(([label, href]) => (
              <Link key={href} href={href} className="px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
                {label}
              </Link>
            ))}
          </nav>

          <div className="hidden items-center gap-3 lg:flex">
            <ThemeToggle />
            {/* TEK KAPI: koç, öğrenci ve veli aynı ekrandan girer. */}
            <Link href="/login" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              Giriş yap
            </Link>
            <Link href={registerHref('navbar')} className={buttonVariants({ size: 'sm' })}>
              {TRIAL_CTA_LABEL}
            </Link>
          </div>

          <button
            type="button"
            className="rounded-md p-2 transition-colors hover:bg-muted lg:hidden"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Menü"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        // max-h + scroll: yatay tutulan telefonlarda panel ekranı taşıyordu.
        <div className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-b bg-background px-6 pb-4 lg:hidden">
          <nav className="flex flex-col gap-1 pt-2">
            {NAV_LINKS.map(([label, href]) => (
              <Link
                key={href}
                href={href}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-11 items-center rounded-xl px-3 text-base font-medium transition-colors hover:bg-muted"
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="flex flex-col gap-2 mt-3 pt-3 border-t border-border">
            <ThemeToggle showLabel className="w-full" onToggled={() => setMobileOpen(false)} />
            <Link href="/login" className={buttonVariants({ variant: 'outline', size: 'sm', className: 'w-full' })}>
              Giriş yap
            </Link>
            <Link href={registerHref('navbar')} className={buttonVariants({ size: 'sm', className: 'w-full' })}>
              {TRIAL_CTA_LABEL}
            </Link>
          </div>
        </div>
      )}
    </header>
  )
}
