import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'

import { randomUUID } from 'expo-crypto'

import type { HaftamDay } from '@iz/shared/haftam'
import { deliverWorks, loadHaftamView, moveWorks, updateTask, type HaftamView } from '@iz/shared/loaders/haftam'
import { addDelivery, type StudentProgress } from '@iz/shared/loaders/student-progress'
import * as haftam from '@iz/shared/services/student-haftam'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'
import type { HaftamAction } from '@/lib/outbox'
import { enqueueAndFlush, haftamOp, workOp } from './outbox-sync'
import { progressKey } from './progress-queries'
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
  message?: (v: V, res: haftam.HaftamResult) => string | null,
  optimistic?: (view: HaftamView, v: V) => HaftamView
) {
  const qc = useQueryClient()
  const ctx = useStudent().data
  const key = ['student', 'haftam', ctx?.studentId]
  return useMutation({
    onMutate: async (v: V) => {
      if (!optimistic) return { prev: undefined }
      await qc.cancelQueries({ queryKey: key })
      const prev = qc.getQueryData<HaftamView | null>(key)
      if (prev) qc.setQueryData(key, optimistic(prev, v))
      return { prev }
    },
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
    onError: (e: Error, _v, c) => {
      if (c?.prev) qc.setQueryData(key, c.prev)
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
export function useCompleteCard({ quiet = false }: { /** Ekran sonucu kendisi gösteriyor (daire, palamut, iz). */ quiet?: boolean } = {}) {
  const qc = useQueryClient()
  const ctx = useStudent().data
  const week = ['student', 'haftam', ctx?.studentId]
  const progress = progressKey(ctx?.studentId)
  return useMutation({
    networkMode: 'always',
    onMutate: async (v: { ids: string[]; label: string }) => {
      await Promise.all([qc.cancelQueries({ queryKey: week }), qc.cancelQueries({ queryKey: progress })])
      const prev = { week: qc.getQueryData<HaftamView | null>(week), progress: qc.getQueryData<StudentProgress>(progress) }
      if (prev.week) qc.setQueryData(week, deliverWorks(prev.week, v.ids))
      if (prev.progress) qc.setQueryData(progress, addDelivery(prev.progress, v.ids.length))
      return prev
    },
    mutationFn: async (v: { ids: string[]; label: string }) => {
      if (!ctx) throw new Error('Öğrenci bilgisi yüklenemedi.')
      const queued = await enqueueAndFlush(workOp(ctx.studentId, v.ids, v.label))
      return { v, queued }
    },
    onSuccess: ({ v, queued }) => {
      if (queued) {
        toast.success('Bağlantı yok; internet gelince gönderilecek.')
        return
      }
      if (!quiet) toast.success(`${v.ids.length} çalışma öğretmenine gönderildi.`)
      void qc.invalidateQueries({ queryKey: ['student'] })
    },
    onError: (e: Error, _v, prev) => {
      if (prev?.week) qc.setQueryData(week, prev.week)
      if (prev?.progress) qc.setQueryData(progress, prev.progress)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      toast.error(e.message)
    },
  })
}
export const useUndoCard = () =>
  useHaftamMutation((_c, ids: string[]) => haftam.revertWorkItems(supabase, ids), () => 'Geri alındı.')
/**
 * ÇEVRİMDIŞI ÇALIŞAN Haftam yazımları (P4c): önce giden kutusuna, sonra
 * hemen gönderim. `optimistic` verilirse ekran anında güncellenir; sunucu
 * reddederse geri alınır. Bağlantı yoksa "internet gelince kaydedilecek".
 */
function useQueuedHaftam<V>(
  build: (v: V) => { action: HaftamAction; label: string },
  opts: { sent?: (v: V) => string | null; optimistic?: (view: HaftamView, v: V) => HaftamView } = {}
) {
  const qc = useQueryClient()
  const ctx = useStudent().data
  const key = ['student', 'haftam', ctx?.studentId]
  return useMutation({
    networkMode: 'always',
    onMutate: async (v: V) => {
      if (!opts.optimistic) return { prev: undefined }
      await qc.cancelQueries({ queryKey: key })
      const prev = qc.getQueryData<HaftamView>(key)
      if (prev) qc.setQueryData<HaftamView>(key, opts.optimistic(prev, v))
      return { prev }
    },
    mutationFn: async (v: V) => {
      if (!ctx) throw new Error('Öğrenci bilgisi yüklenemedi.')
      const { action, label } = build(v)
      return { v, queued: await enqueueAndFlush(haftamOp(ctx, action, label)) }
    },
    onSuccess: ({ v, queued }) => {
      void Haptics.selectionAsync()
      if (queued) {
        toast.success('Bağlantı yok; internet gelince kaydedilecek.')
        return
      }
      const m = opts.sent?.(v)
      if (m) toast.success(m)
      void qc.invalidateQueries({ queryKey: ['student'] })
    },
    onError: (e: Error, _v, c) => {
      if (c?.prev) qc.setQueryData(key, c.prev)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      toast.error(e.message)
    },
  })
}

const mapDay = (view: HaftamView, date: string, f: (d: HaftamDay) => HaftamDay): HaftamView => ({
  ...view,
  days: view.days.map(d => (d.date === date ? f(d) : d)),
})
const mapItems = (view: HaftamView, f: (items: HaftamDay['personalItems']) => HaftamDay['personalItems']): HaftamView => ({
  ...view,
  days: view.days.map(d => ({ ...d, personalItems: f(d.personalItems) })),
})

export const useMoveCard = () =>
  useQueuedHaftam((v: { ids: string[]; date: string | null }) => ({ action: { fn: 'setPlanDates', ids: v.ids, date: v.date }, label: 'Gün değişikliği' }), {
    sent: v => (v.date ? 'Planına eklendi.' : 'Plandan çıkarıldı.'),
    optimistic: (view, v) => moveWorks(view, v.ids, v.date),
  })
export const useDayNote = () =>
  useQueuedHaftam((v: { date: string; text: string }) => ({ action: { fn: 'setDayNote', date: v.date, text: v.text }, label: 'Gün notu' }), {
    sent: () => 'Not kaydedildi.',
    optimistic: (view, v) => mapDay(view, v.date, d => ({ ...d, dayNote: v.text.trim() || null })),
  })
/** Kimlik CİHAZDA üretilir: çevrimdışında eklenen madde hemen işaretlenip silinebilir. */
export function useAddPersonal() {
  const m = useQueuedHaftam(
    (v: { id: string; date: string; title: string }) => ({ action: { fn: 'addPersonalItem', itemId: v.id, date: v.date, title: v.title }, label: 'Kişisel madde' }),
    { optimistic: (view, v) => mapDay(view, v.date, d => ({ ...d, personalItems: [...d.personalItems, { id: v.id, title: v.title.trim(), done: false }] })) }
  )
  return { ...m, mutate: (v: { date: string; title: string }, o?: Parameters<typeof m.mutate>[1]) => m.mutate({ ...v, id: randomUUID() }, o) }
}
export const useTogglePersonal = () =>
  useQueuedHaftam((v: { id: string; done: boolean }) => ({ action: { fn: 'togglePersonalItem', itemId: v.id, done: v.done }, label: 'Kişisel madde' }), {
    optimistic: (view, v) => mapItems(view, items => items.map(i => (i.id === v.id ? { ...i, done: v.done } : i))),
  })
export const useDeletePersonal = () =>
  useQueuedHaftam((id: string) => ({ action: { fn: 'deletePersonalItem', itemId: id }, label: 'Kişisel madde' }), {
    optimistic: (view, id) => mapItems(view, items => items.filter(i => i.id !== id)),
  })
export const useTaskDone = () =>
  useHaftamMutation((_c, v: { id: string; done: boolean }) => haftam.setTaskDone(supabase, v.id, v.done), undefined, (view, v) =>
    updateTask(view, v.id, { status: v.done ? 'done' : 'open', completedAt: v.done ? new Date().toISOString() : null })
  )
export const useMoveTask = () =>
  useHaftamMutation(
    (c, v: { id: string; date: string | null }) => haftam.setTaskPlanDate(supabase, c, v.id, v.date),
    v => (v.date ? 'Planına eklendi.' : 'Plandan çıkarıldı.'),
    (view, v) => updateTask(view, v.id, { plannedForDate: v.date })
  )
export const useChecklistItem = () =>
  useHaftamMutation((_c, v: { id: string; done: boolean }) => haftam.toggleChecklistItem(supabase, v.id, v.done))
export const useTaskMinutes = () =>
  useHaftamMutation(
    (_c, v: { id: string; total: number; added: number }) => haftam.setTaskMinutes(supabase, v.id, v.total),
    v => `${v.total} dk kaydedildi.`
  )
export const useAddOwnTask = () =>
  useHaftamMutation((c, input: Parameters<typeof haftam.addOwnTask>[2]) => haftam.addOwnTask(supabase, c, input), () => 'Çalışma eklendi.')
export const useDeleteOwnTask = () =>
  useHaftamMutation((_c, id: string) => haftam.deleteOwnTask(supabase, id), () => 'Silindi.')
export const useItemNote = () =>
  useQueuedHaftam((v: { id: string; text: string }) => ({ action: { fn: 'setItemNote', itemId: v.id, text: v.text }, label: 'Çalışma notu' }), {
    sent: () => 'Not kaydedildi.',
  })
/** Günlük durum bildirimi (check-in) de çevrimdışı çalışır; RPC tekrarda "zaten gönderildi" döner. */
export const useSubmitCheckIn = () =>
  useQueuedHaftam((v: { id: string; mood: string; message: string }) => ({ action: { fn: 'submitCheckIn', checkInId: v.id, mood: v.mood, message: v.message }, label: 'Durum bildirimi' }), {
    sent: () => 'Durum bildirimin gönderildi.',
  })
