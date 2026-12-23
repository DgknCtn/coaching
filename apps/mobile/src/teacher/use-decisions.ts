import { useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import type { ApprovalGroup } from '@iz/shared/loaders/teacher-approvals'
import { approveSelected, rejectSelected } from '@iz/shared/services/teacher-approvals'
import { countApproval } from '@/lib/store-review'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'
import { useTeacher } from './use-teacher'

/** Bildirimdeki "Geri al" süresinden (5 sn) az uzun: son anda dokunan da yetişir. */
const UNDO_MS = 5_300

type Decision = { group: ApprovalGroup; approve: boolean; note?: string }

/**
 * Onay destesinin kararları. Onayın sunucuda geri dönüşü yok (öğrenciye
 * bildirim gider); bu yüzden karar 5 sn bekletilir. Sıradaki karar, ekranın
 * kapanması ya da uygulamanın arkaya gitmesi bekleyeni hemen gönderir.
 */
export function useDecisions() {
  const qc = useQueryClient()
  const workspaceId = useTeacher()?.workspaceId
  const [decided, setDecided] = useState<ReadonlySet<string>>(new Set())
  const waiting = useRef<{ timer: ReturnType<typeof setTimeout>; send: () => void } | null>(null)

  const mark = (group: ApprovalGroup, on: boolean) =>
    setDecided(prev => {
      const next = new Set(prev)
      for (const { id } of group.items) if (on) next.add(id)
      else next.delete(id)
      return next
    })

  const save = useMutation({
    networkMode: 'always',
    mutationFn: async ({ group, approve, note }: Decision) => {
      if (!workspaceId) throw new Error('Çalışma alanı yüklenemedi.')
      const ids = group.items.map(i => i.id)
      const r = approve ? await approveSelected(supabase, ids) : await rejectSelected(supabase, workspaceId, ids, note)
      if (r.error) throw new Error(r.error)
      if ('failed' in r && r.failed) throw new Error(`${r.failed} çalışma geri gönderilemedi.`)
    },
    onError: (e: Error, { group }) => {
      mark(group, false)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      toast.error(e.message)
    },
    // Liste yenilenene kadar gizli kalır; sonra bırakılır, çünkü geri
    // gönderilen çalışma aynı kimlikle yeniden teslim edilir.
    onSuccess: async (_r, { group, approve }) => {
      await qc.invalidateQueries({ queryKey: ['teacher'] })
      mark(group, false)
      // Bekleyen karar varken pencere açılmaz.
      if (approve && !waiting.current) void countApproval()
    },
  })

  function flush() {
    const w = waiting.current
    if (!w) return
    clearTimeout(w.timer)
    waiting.current = null
    w.send()
  }
  const latest = useRef(flush)
  useEffect(() => {
    latest.current = flush
  })
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => s === 'background' && latest.current())
    return () => {
      sub.remove()
      latest.current()
    }
  }, [])

  function decide(d: Decision) {
    flush()
    mark(d.group, true)
    const entry = { timer: setTimeout(() => latest.current(), UNDO_MS), send: () => save.mutate(d) }
    waiting.current = entry
    toast.undo(`${d.group.studentName} ${d.approve ? 'onaylandı' : 'geri gönderildi'}.`, () => {
      if (waiting.current !== entry) return
      clearTimeout(entry.timer)
      waiting.current = null
      mark(d.group, false)
    })
  }

  return { decide, isDecided: (g: ApprovalGroup) => g.items.every(i => decided.has(i.id)) }
}
