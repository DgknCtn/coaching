import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface Todo {
  id: string
  tone: 'destructive' | 'warning'
  title: string
  detail?: string
  href: string
}

const SHOWN = 8

function Row({ item }: { item: Todo }) {
  return (
    <li>
      <Link
        href={item.href}
        className="flex min-h-12 items-center gap-3 px-4 py-2.5 text-sm transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <span aria-hidden className={cn('size-2 shrink-0 rounded-full', item.tone === 'destructive' ? 'bg-destructive' : 'bg-warning')} />
        <span className="min-w-0 flex-1">
          {item.tone === 'destructive' && <span className="sr-only">Acil: </span>}
          <span className="font-medium break-words">{item.title}</span>
          {item.detail && <span className="block text-muted-foreground">{item.detail}</span>}
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  )
}

/** Yapılacaklar: ilk sekizi açık, kalanı tek dokunuşla. */
export function TodoList({ items }: { items: Todo[] }) {
  const rest = items.slice(SHOWN)
  return (
    <>
      <ul className="divide-y">
        {items.slice(0, SHOWN).map((i) => (
          <Row key={i.id} item={i} />
        ))}
      </ul>
      {rest.length > 0 && (
        <details className="border-t">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
            {rest.length} iş daha
          </summary>
          <ul className="divide-y border-t">
            {rest.map((i) => (
              <Row key={i.id} item={i} />
            ))}
          </ul>
        </details>
      )}
    </>
  )
}
