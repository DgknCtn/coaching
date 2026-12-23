'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronRight, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import type { LibraryBook } from '@iz/shared/services/book-library'
import { pickFirstBookAction } from './actions'

export function PickBook({ studentId, books }: { studentId: string; books: (LibraryBook & { library: boolean })[] }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [picked, setPicked] = useState<string | null>(null)
  return (
    <ul className="mt-5 divide-y overflow-hidden rounded-[20px] border bg-card">
      {books.map(b => (
        <li key={b.id}>
          <button
            type="button"
            disabled={pending}
            className="flex min-h-16 w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
            onClick={() => {
              setPicked(b.id)
              start(async () => {
                const r = await pickFirstBookAction(studentId, b.id, b.library)
                if (r.error) toast.error(r.error)
                else router.refresh()
              })
            }}
          >
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{b.title}</span>
              <span className="block text-sm text-muted-foreground">{[b.subject, b.publisher].filter(Boolean).join(' · ')}</span>
            </span>
            {pending && picked === b.id ? <Loader2 aria-label="Hazırlanıyor" className="size-5 animate-spin" /> : <ChevronRight aria-hidden className="size-5 text-muted-foreground" />}
          </button>
        </li>
      ))}
    </ul>
  )
}
