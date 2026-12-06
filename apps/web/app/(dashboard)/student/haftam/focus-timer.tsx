'use client'

import { useEffect, useState, useTransition } from 'react'
import { Loader2, Play, Square, Timer } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { FOCUS_TARGET_MINUTES, focusMinutes, formatFocusMinutes } from '@iz/shared/focus'
import { recordFocusAction } from './actions'

// ODAK ZAMANLAYICISI (§5.1-5, 183). Başlangıç tarayıcıda tutulur: sayfa
// yenilenince ya da sekme kapanıp açılınca sayaç kaldığı yerden sürer.
// Depolama erişilemezse zamanlayıcı yine çalışır, yalnız yenilemede
// sıfırlanır.

const KEY = 'iz-odak-baslangic'

function readStart(): number | null {
  try {
    const v = Number(localStorage.getItem(KEY))
    return Number.isFinite(v) && v > 0 ? v : null
  } catch {
    return null
  }
}
function writeStart(v: number | null) {
  try {
    if (v === null) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, String(v))
  } catch {}
}

export function FocusTimer({ weekMinutes }: { weekMinutes: number }) {
  const [start, setStart] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [pending, startTransition] = useTransition()

  useEffect(() => setStart(readStart()), [])
  useEffect(() => {
    if (start === null) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [start])

  const elapsed = start === null ? 0 : Math.max(0, now - start)
  const mm = String(Math.floor(elapsed / 60_000)).padStart(2, '0')
  const ss = String(Math.floor((elapsed % 60_000) / 1000)).padStart(2, '0')
  const reachedTarget = elapsed >= FOCUS_TARGET_MINUTES * 60_000

  function begin() {
    const t = Date.now()
    writeStart(t)
    setStart(t)
    setNow(t)
  }

  function finish() {
    if (start === null) return
    const minutes = focusMinutes(start, Date.now())
    const startedAt = new Date(start).toISOString()
    writeStart(null)
    setStart(null)
    if (minutes < 1) {
      toast.message('1 dakikadan kısa oturum kaydedilmedi.')
      return
    }
    startTransition(async () => {
      const res = await recordFocusAction(startedAt, minutes)
      if (res.error) toast.error(res.error)
      else toast.success(`${formatFocusMinutes(minutes)} odak kaydedildi.`)
    })
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card px-4 py-3">
      <Timer className="size-4 text-muted-foreground" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">Odak zamanlayıcısı</p>
        <p className="text-xs text-muted-foreground">
          Son 7 gün: {formatFocusMinutes(weekMinutes)}
          {start === null ? ` · ${FOCUS_TARGET_MINUTES} dakikalık oturumlarla çalış` : reachedTarget ? ' · hedefe ulaştın, mola verebilirsin' : ''}
        </p>
      </div>
      {start !== null && (
        <span className="font-mono text-lg tabular-nums" aria-live="off">
          {mm}:{ss}
        </span>
      )}
      {start === null ? (
        <Button size="sm" onClick={begin} disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Play />}
          Başlat
        </Button>
      ) : (
        <Button size="sm" variant="outline" onClick={finish}>
          <Square />
          Bitir ve kaydet
        </Button>
      )}
    </div>
  )
}
