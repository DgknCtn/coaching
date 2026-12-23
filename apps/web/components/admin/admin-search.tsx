import { Search } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Panel araması: düz GET formu, sonuç adresi paylaşılabilir. */
export function AdminSearch({ defaultValue, autoFocus, className }: { defaultValue?: string; autoFocus?: boolean; className?: string }) {
  return (
    <form action="/admin/ara" role="search" className={cn('relative', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <input
        type="search"
        name="q"
        minLength={2}
        maxLength={100}
        required
        defaultValue={defaultValue}
        autoFocus={autoFocus}
        placeholder={autoFocus === undefined ? 'Panelde ara…' : 'Müşteri, öğretmen ya da talep…'}
        aria-label="Panelde ara"
        className="h-9 w-full rounded-md border border-input bg-card pr-3 pl-8 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
      />
    </form>
  )
}
