import Link from 'next/link'
import { ArrowRight, Megaphone } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { countNewLeads } from '@/lib/coach-page'

/** Bugün'de bekleyen ön görüşme isteği. Yoksa çizilmez. */
export async function NewLeadsCard() {
  const count = await countNewLeads(await createClient())
  if (count === 0) return null
  return (
    <Link href="/teacher/tanitim" className="flex items-center gap-3 rounded-lg border bg-card p-4 text-sm font-medium hover:bg-muted/50">
      <Megaphone className="size-4 text-primary" aria-hidden />
      <span className="flex-1">{count} yeni ön görüşme isteği</span>
      <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
    </Link>
  )
}
