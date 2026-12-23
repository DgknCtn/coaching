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
  className?: string
}

export function EmptyState({ icon: Icon, mascot, title, description, action, className }: EmptyStateProps) {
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
            <Button variant="outline" size="sm" render={<Link href={action.href} />}>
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
