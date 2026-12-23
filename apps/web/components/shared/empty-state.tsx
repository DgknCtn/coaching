import Link from 'next/link'
import { type LucideIcon } from 'lucide-react'
import type { MascotPose } from '@iz/shared/mascot'
import { Mascot } from '@/components/shared/mascot'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface EmptyStateProps {
  icon: LucideIcon
  /** Sayfanın tamamı boşsa simge yerine sincap; tablo ve listede verilmez. */
  mascot?: MascotPose
  title: string
  description?: string
  action?: {
    label: string
    href?: string
    onClick?: () => void
  }
  /** Kartın ya da bölümün içinde: tek satır, büyük boşluk yok. */
  compact?: boolean
  className?: string
}

export function EmptyState({ icon: Icon, mascot, title, description, action, compact, className }: EmptyStateProps) {
  if (compact) {
    return (
      <div className={cn('flex items-start gap-3 px-4 py-4 text-sm', className)}>
        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <p className="min-w-0">
          <span className="font-medium">{title}</span>
          {description && <span className="block text-muted-foreground">{description}</span>}
        </p>
      </div>
    )
  }
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-16 text-center', className)}>
      {mascot ? <Mascot pose={mascot} height={112} className="mb-2" /> : <Icon className="size-5 text-muted-foreground" />}
      <p className="mt-3 text-sm font-medium text-foreground">{title}</p>
      {description && (
        <p className="mt-1 max-w-xs text-sm text-muted-foreground">{description}</p>
      )}
      {action && (
        <div className="mt-6">
          {action.href ? (
            <Button variant="outline" size="sm" nativeButton={false} render={<Link href={action.href} />}>
              {action.label}
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={action.onClick}>
              {action.label}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
