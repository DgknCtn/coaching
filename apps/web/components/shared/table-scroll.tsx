import { cn } from '@/lib/utils'

/**
 * Dar ekranda yana kayan tablo. İçinde odaklanacak bir şey yoksa klavye
 * kullanıcısı sağdaki sütunlara ulaşamıyor (WCAG 2.1.1); kutunun kendisi
 * odaklanır ve ok tuşlarıyla kayar.
 */
export function TableScroll({
  label = 'Yana kaydırılabilir tablo',
  className,
  children,
}: {
  label?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div
      role="group"
      aria-label={label}
      tabIndex={0}
      className={cn(
        'overflow-x-auto outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
        className
      )}
    >
      {children}
    </div>
  )
}
