'use client'

import { useTransition } from 'react'
import { toast } from 'sonner'
import type { HaftamCard } from '@/lib/haftam'
import { revertWorkItemsAction, setItemNoteAction, setPlanDatesAction, submitWorkItemsAction } from './actions'

// Bir çalışma kartının işlemleri. Seçili günün büyük kartı (day-view.tsx) ile
// haftanın tamamındaki küçük kart (work-card.tsx) aynı işi yapar.

const REFUSED = 'İşlem tamamlanamadı. İnternetini kontrol edip tekrar dene.'

export function useWork(card: HaftamCard, onDone?: () => void) {
  const [isPending, startTransition] = useTransition()
  const ids = card.works.map(w => w.id)

  async function attempt(run: () => Promise<{ error?: string } | undefined>, ok: string) {
    const res = await run().catch(() => ({ error: REFUSED }))
    if (res?.error) toast.error(res.error)
    else toast.success(ok)
    return !res?.error
  }
  const revert = (which: string[]) => attempt(() => revertWorkItemsAction(which), 'Geri alındı.')

  return {
    isPending,
    move: (next: string) =>
      startTransition(async () => {
        await attempt(() => setPlanDatesAction(ids, next || null), next ? 'Planına eklendi.' : 'Plandan çıkarıldı.')
      }),
    /** Verilmezse kartın kalan bütün çalışmaları; gün verilmezse bugün. */
    finish: (which?: string[], studiedOn?: string) =>
      startTransition(async () => {
        const sent = which ?? card.works.filter(w => !w.submitted).map(w => w.id)
        const res = await submitWorkItemsAction(sent, studiedOn).catch(() => ({ error: REFUSED, count: undefined }))
        if (res?.error) {
          toast.error(res.error)
          return
        }
        toast.success(`${res.count ?? sent.length} çalışma bitti.`, { action: { label: 'Geri al', onClick: () => void revert(sent) } })
        onDone?.()
      }),
    undo: () =>
      startTransition(async () => {
        await revert(ids)
      }),
    saveNote: (text: string) =>
      startTransition(async () => {
        await attempt(() => setItemNoteAction(ids[0], text), 'Notun kaydedildi.')
      }),
  }
}
