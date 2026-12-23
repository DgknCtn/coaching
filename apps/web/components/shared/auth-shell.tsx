import type { LucideIcon } from 'lucide-react'
import { Lock } from 'lucide-react'
import { BRAND } from '@/lib/brand'
import { BrandMark } from '@/components/shared/brand-mark'
import { Mascot } from '@/components/shared/mascot'

interface AuthShellProps {
  title: string
  description: string
  children: React.ReactNode
  footer?: React.ReactNode
  /** Sağ karttaki başlığın üstündeki küçük rozet. Verilmezse gösterilmez. */
  badge?: string
  /** Rozetin ikonu. Varsayılan kilit; güvenlikle ilgisi olmayan rozetlerde değiştirin. */
  badgeIcon?: LucideIcon
  /** Sol paneldeki tanıtım içeriği. Verilmezse giriş odaklı varsayılan. */
  hero?: {
    title: string
    /** Verilirse sırayla yazılır (kayıt: ilk ödeve üç adım). */
    steps?: string[]
  }
}

/**
 * Giriş/kayıt/davet ekranlarının ortak kabuğu.
 *
 * Solda ürünü anlatan tanıtım paneli, sağda yüzen form kartı. Tanıtım
 * paneli yalnız lg ve üstünde görünür: dar ekranda formu aşağı iterek
 * kullanıcıyı kaydırmaya zorlardı. Mobilde marka satırı kartın içine
 * taşınır, yoksa ekranda hiç marka kalmazdı.
 */

// Üç panel kartı; sol tanıtımın tek değişmeyen parçası olduğu için
// bileşen dışında sabit duruyor, her render'da yeniden kurulmuyor.
//
// Metinler middleware'deki gerçek rol alanlarını anlatıyor
// (/teacher, /student, /parent) — giriş ekranında verilen söz ile
// giriş sonrası görülen ekran birbirini tutmalı.
const DEFAULT_HERO: NonNullable<AuthShellProps['hero']> = { title: 'Geride kalan öğrenciyi hafta bitmeden görün.' }

export function AuthShell({
  title,
  description,
  children,
  footer,
  badge,
  badgeIcon: BadgeIcon = Lock,
  hero = DEFAULT_HERO,
}: AuthShellProps) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-canvas-warm p-10 lg:flex xl:p-14">
        <div aria-hidden className="absolute -bottom-72 -right-24 size-[640px] rounded-full bg-brand-surface" />
        <div className="relative flex items-center gap-3">
          <BrandMark size={32} />
          <span className="text-base font-semibold">{BRAND.name}</span>
        </div>
        <div className="relative mt-16 flex-1">
          <p className="max-w-md font-heading text-4xl font-bold leading-[1.1] tracking-tight text-balance xl:text-5xl">{hero.title}</p>
          {hero.steps && (
            <ol className="mt-8 space-y-4 text-lg">
              {hero.steps.map((step, i) => (
                <li key={step} className="flex items-center gap-3">
                  <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                    {i + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          )}
        </div>
        <Mascot pose="wave" height={300} className="relative -mb-10 self-end xl:-mb-14" />
      </div>

      <div className="flex min-h-screen items-center justify-center bg-background p-6 md:p-10 lg:min-h-0">
        <div className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-xl shadow-black/5 sm:p-8">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <BrandMark size={32} />
            <span className="text-sm font-semibold">{BRAND.name}</span>
          </div>

          <div className="mb-7">
            {badge && (
              <span className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                <BadgeIcon className="size-3" aria-hidden />
                {badge}
              </span>
            )}
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">{description}</p>
          </div>

          {children}

          {footer && <div className="mt-8">{footer}</div>}
        </div>
      </div>
    </div>
  )
}
