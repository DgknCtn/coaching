'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { closeStaleOverdueAction } from './actions'

// ESKİ GECİKMELER (İnceleme raporu B3, migration 179). 30 günden eski
// teslim edilmemiş kalemler öğrenci durumuna ve "Süresi Geçen" sayısına
// katılmıyor; burada ayrıca söylenir. Toplu kapatma kalemleri SİLMEZ:
// "serbest bırakıldı" olarak gerekçesiyle kalır. İki adımlı onay.

export function StaleOverdueBanner({ count }: { count: number }) {
  const [confirming, setConfirming] = useState(false)
  const [pending, start] = useTransition()
  if (count <= 0) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3 text-sm">
      <p className="min-w-0 text-muted-foreground">
        <span className="font-medium text-foreground tabular-nums">{count}</span> ödev kaleminin teslim tarihi 30 günden önce geçti.
        Bunlar öğrenci durumuna ve &quot;Süresi Geçen&quot; sayısına katılmıyor.
      </p>
      {confirming ? (
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Kalemler serbest bırakılır, silinmez.</span>
          <Button
            size="sm"
            variant="destructive"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await closeStaleOverdueAction()
                if (r.error) toast.error(r.error)
                else toast.success(`${r.released} eski kalem kapatıldı.`)
                setConfirming(false)
              })
            }
          >
            {pending && <Loader2 className="animate-spin" />}
            Kapat
          </Button>
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => setConfirming(false)}>
            Vazgeç
          </Button>
        </div>
      ) : (
        <Button size="sm" variant="outline" onClick={() => setConfirming(true)}>
          Eski gecikmeleri kapat
        </Button>
      )}
    </div>
  )
}
