'use client'

import { useEffect, useId, useState, useTransition } from 'react'
import { Loader2, Square, Timer } from 'lucide-react'
import { toast } from 'sonner'
import { FOCUS_MAX_MINUTES, FREE_WORK_TITLE, focusMinutes, focusStart, formatFocusClock, formatFocusMinutes, looksForgotten, type RunningFocus } from '@iz/shared/focus'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { openFocusStore, writeFocus } from '@/lib/focus-store'
import { deleteFocusAction, recordFocusAction } from './haftam/actions'
import { useRunningFocus } from './haftam/focus-start'

// SÜREN ÇALIŞMA. Sayaç hangi sayfadan başlarsa başlasın altta görünür: öğrenci
// kitabına ya da Hata Defteri'ne geçince unutulmasın.

export function FocusBar({ studentId }: { studentId: string }) {
  useEffect(() => openFocusStore(studentId), [studentId])
  const running = useRunningFocus()
  if (!running) return null
  return (
    <>
      {/* Şerit sayfanın son satırını örtmesin. */}
      <div aria-hidden className="h-24" />
      <Bar key={running.id} running={running} />
    </>
  )
}

function Bar({ running }: { running: RunningFocus }) {
  const [now, setNow] = useState(() => Date.now())
  const [asking, setAsking] = useState(false)
  const [minutes, setMinutes] = useState('')
  const [pending, startTransition] = useTransition()
  const id = useId()
  const stopped = running.stoppedMinutes

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  function save(m: number) {
    const startedAt = new Date(focusStart(running.startedAt, Date.now(), m)).toISOString()
    startTransition(async () => {
      const res = await recordFocusAction({ id: running.id, startedAt, minutes: m, work: running.work, taskId: running.taskId })
      if (res.error) {
        // Kayıt kaybolmaz, süre de akmaz: aynı dakika yeniden gönderilir.
        writeFocus({ ...running, stoppedMinutes: m })
        toast.error(res.error)
        return
      }
      writeFocus(null)
      toast.success(`${formatFocusMinutes(m)} kaydedildi.`, {
        action: {
          label: 'Geri al',
          onClick: () =>
            void deleteFocusAction({ id: running.id, minutes: m, taskId: running.taskId }).then(r => (r.error ? toast.error(r.error) : toast.success('Kayıt silindi.'))),
        },
      })
    })
  }

  function finish() {
    if (stopped) return save(stopped)
    const at = Date.now()
    if (looksForgotten(running.startedAt, at)) {
      setAsking(true)
      return
    }
    const m = focusMinutes(running.startedAt, at)
    if (m >= 1) return save(m)
    writeFocus(null)
    toast.message('1 dakikadan kısa çalışma kaydedilmedi.')
  }

  const typed = Number(minutes)
  const valid = Number.isInteger(typed) && typed >= 1 && typed <= FOCUS_MAX_MINUTES

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pl-60 print:hidden">
      <div className="pointer-events-auto mx-auto max-w-xl rounded-2xl border bg-popover px-4 py-3 text-popover-foreground shadow-lg">
        {asking ? (
          <form
            className="flex flex-wrap items-center gap-x-3 gap-y-2"
            onSubmit={e => {
              e.preventDefault()
              if (valid) save(typed)
            }}
          >
            <label htmlFor={id} className="min-w-0 flex-1 basis-56 text-sm">
              <span className="font-medium">Sayaç açık kalmış olabilir.</span> Gerçekte kaç dakika çalıştın?
            </label>
            <Input id={id} autoFocus inputMode="numeric" autoComplete="off" value={minutes} onChange={e => setMinutes(e.target.value.replace(/\D/g, ''))} placeholder="dk" className="h-11 w-20 sm:h-9" />
            <Button type="submit" className="h-11 sm:h-9" disabled={!valid || pending}>
              {pending && <Loader2 className="animate-spin" />}
              Kaydet
            </Button>
            <Button type="button" variant="ghost" className="h-11 sm:h-9" disabled={pending} onClick={() => writeFocus(null)}>
              Kaydetme
            </Button>
          </form>
        ) : (
          <div className="flex items-center gap-3">
            <Timer className="size-5 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{running.work?.title ?? FREE_WORK_TITLE}</p>
              {stopped ? <p className="text-xs text-warning-foreground">Henüz kaydedilmedi</p> : running.work?.detail && <p className="truncate text-xs text-muted-foreground">{running.work.detail}</p>}
            </div>
            <span role="timer" aria-live="off" className="text-lg font-semibold tabular-nums">
              {stopped ? formatFocusMinutes(stopped) : formatFocusClock(now - running.startedAt)}
            </span>
            <Button className="h-11 sm:h-9" onClick={finish} disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <Square />}
              {stopped ? 'Tekrar dene' : 'Durdur'}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
