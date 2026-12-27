'use client'

import type { ReactNode } from 'react'
import { Popover } from '@base-ui/react/popover'
import { Info } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Açıklama cümlesi yerine bilgi simgesi: üzerine gelince ya da dokununca açılır. */
export function InfoHint({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <Popover.Root>
      <Popover.Trigger
        openOnHover
        delay={150}
        aria-label={label}
        className={cn('inline-flex shrink-0 rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground max-md:p-2', className)}
      >
        <Info aria-hidden className="size-3.5" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={6} collisionPadding={8} className="z-50">
          <Popover.Popup className="max-w-72 rounded-lg border bg-popover px-3 py-2 text-xs font-normal text-popover-foreground shadow-md">
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
