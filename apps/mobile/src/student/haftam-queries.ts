import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'

import { loadHaftamView } from '@iz/shared/loaders/haftam'
import * as haftam from '@iz/shared/services/student-haftam'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'
import { enqueueAndFlush, workOp } from './outbox-sync'
import { useStudent } from './use-student'

// Haftam verisi ve işlemleri web ile AYNI paylaşılan koddan
// (@iz/shared/loaders/haftam, services/student-haftam).

export function useHaftam() {
  const ctx = useStudent().data
  return useQuery({
    queryKey: ['student', 'haftam', ctx?.studentId],
    enabled: !!ctx,
    queryFn: () => loadHaftamView(supabase, { studentId: ctx!.studentId, workspaceId: ctx!.workspaceId }),
  })
}

type Ctx = { studentId: string; workspaceId: string }

function useHaftamMutation<V>(
  run: (ctx: Ctx, v: V) => Promise<haftam.HaftamResult>,
  message?: (v: V, res: haftam.HaftamResult) => string | null
) {
  const qc = useQueryClient()
  const ctx = useStudent().data
  return useMutation({
    mutationFn: async (v: V) => {
      if (!ctx) throw new Error('Öğrenci bilgisi yüklenemedi.')
      const res = await run(ctx, v)
      if (res.error) throw new Error(res.error)
      return { v, res }
    },
    onSuccess: ({ v, res }) => {
      void Haptics.selectionAsync()
      const m = message?.(v, res)
      if (m) toast.success(m)
      void qc.invalidateQueries({ queryKey: ['student'] })
    },
    onError: (e: Error) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      toast.error(e.message)
    },
  })
}

/**
 * "Bitirdim" ÇEVRİMDIŞI ÇALIŞIR (P4): işlem önce giden kutusuna yazılır,
 * sonra hemen gönderilmeye çalışılır. Bağlantı yoksa kart "gönderilecek"
 * görünür ve internet gelince kuyruk kendiliğinden boşalır (outbox-sync).
 * `networkMode: 'always'`: TanStack çevrimdışında mutasyonu DURAKLATMASIN —
 * kuyruğa yazmak ağ gerektirmez.
 */
export function useCompleteCard() {
  const qc = useQueryClient()
  const ctx = useStudent().data
  return useMutation({
    networkMode: 'always',
    mutationFn: async (v: { ids: string[]; label: string }) => {
      if (!ctx) throw new Error('Öğrenci bilgisi yüklenemedi.')
      const queued = await enqueueAndFlush(workOp(ctx.studentId, v.ids, v.label))
      return { v, queued }
    },
    onSuccess: ({ v, queued }) => {
      void Haptics.selectionAsync()
      if (queued) toast.success('Bağlantı yok; internet gelince gönderilecek.')
      else {
        toast.success(v.ids.length === 1 ? 'Çalışma tamamlandı.' : `${v.ids.length} çalışma tamamlandı.`)
        void qc.invalidateQueries({ queryKey: ['student'] })
      }
    },
    onError: (e: Error) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      toast.error(e.message)
    },
  })
}
export const useUndoCard = () =>
  useHaftamMutation((_c, ids: string[]) => haftam.revertWorkItems(supabase, ids), () => 'Geri alındı.')
export const useMoveCard = () =>
  useHaftamMutation(
    (c, v: { ids: string[]; date: string | null }) => haftam.setPlanDates(supabase, c, v.ids, v.date),
    v => (v.date ? 'Planına eklendi.' : 'Plandan çıkarıldı.')
  )
export const useDayNote = () =>
  useHaftamMutation((c, v: { date: string; text: string }) => haftam.setDayNote(supabase, c, v.date, v.text), () => 'Not kaydedildi.')
export const useAddPersonal = () =>
  useHaftamMutation((c, v: { date: string; title: string }) => haftam.addPersonalItem(supabase, c, v.date, v.title))
export const useTogglePersonal = () =>
  useHaftamMutation((c, v: { id: string; done: boolean }) => haftam.togglePersonalItem(supabase, c, v.id, v.done))
export const useDeletePersonal = () =>
  useHaftamMutation((c, id: string) => haftam.deletePersonalItem(supabase, c, id))
export const useTaskDone = () =>
  useHaftamMutation((_c, v: { id: string; done: boolean }) => haftam.setTaskDone(supabase, v.id, v.done))
export const useChecklistItem = () =>
  useHaftamMutation((_c, v: { id: string; done: boolean }) => haftam.toggleChecklistItem(supabase, v.id, v.done))
export const useTaskMinutes = () =>
  useHaftamMutation(
    (_c, v: { id: string; total: number; added: number }) => haftam.setTaskMinutes(supabase, v.id, v.total),
    v => `${v.total} dk kaydedildi.`
  )
export const useAddOwnTask = () =>
  useHaftamMutation((c, input: Parameters<typeof haftam.addOwnTask>[2]) => haftam.addOwnTask(supabase, c, input), () => 'Havuza eklendi.')
export const useDeleteOwnTask = () =>
  useHaftamMutation((_c, id: string) => haftam.deleteOwnTask(supabase, id), () => 'Silindi.')
export const useItemNote = () =>
  useHaftamMutation((c, v: { id: string; text: string }) => haftam.setItemNote(supabase, c, v.id, v.text), () => 'Not kaydedildi.')
