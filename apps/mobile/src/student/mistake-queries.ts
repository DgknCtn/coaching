import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'

import { todayDateString } from '@iz/shared/homework-status'
import { loadMistakeData, loadMistakeFormOptions } from '@iz/shared/mistakes/load'
import { mistakeInputSchema, type MistakeInput, type QuestionLogInput } from '@iz/shared/mistakes/schema'
import { firstIssue } from '@iz/shared/validation'
import * as svc from '@iz/shared/services/student-mistakes'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'
import { enqueueAndFlush, mistakeOp } from './outbox-sync'
import type { Uploaded } from './photo'
import { useStudent } from './use-student'

// Hata Defteri verisi ve işlemleri web ile AYNI paylaşılan koddan
// (@iz/shared/mistakes, services/student-mistakes). Fotoğraf adresleri kısa
// süreli imzalı; bu yüzden sorgu diske yazılmaz (meta.persist = false).

export function useMistakes() {
  const ctx = useStudent().data
  return useQuery({
    queryKey: ['student', 'mistakes', ctx?.studentId],
    enabled: !!ctx,
    meta: { persist: false },
    // Yükleyici hata durumunda null döner (web böyle kullanıyor). Mobilde null
    // "Hata Defteri kullanılamıyor" gibi görünüyordu; çevrimdışıyken bile.
    // Hataya çevrilir: ekran "yüklenemedi, bağlantını kontrol et" + Tekrar dene.
    queryFn: async () => {
      const data = await loadMistakeData(supabase, { workspaceId: ctx!.workspaceId, studentId: ctx!.studentId })
      if (!data) throw new Error('Hata Defteri yüklenemedi.')
      return data
    },
  })
}

/** Bugün tekrarı gelen hata sayısı. Defterin fotoğraflarını yüklemez. */
export function useDueMistakes() {
  const ctx = useStudent().data
  const today = todayDateString()
  return useQuery({
    queryKey: ['student', 'mistakes-due', ctx?.studentId, today],
    enabled: !!ctx,
    queryFn: async () => {
      const { count, error } = await supabase
        .from('mistakes')
        .select('id', { count: 'exact', head: true })
        .eq('workspace_id', ctx!.workspaceId)
        .eq('student_id', ctx!.studentId)
        .eq('status', 'review')
        .lte('next_review_on', today)
      if (error) throw error
      return count ?? 0
    },
  })
}

export function useMistakeFormOptions() {
  const ctx = useStudent().data
  return useQuery({
    queryKey: ['student', 'mistake-form', ctx?.studentId],
    enabled: !!ctx,
    queryFn: () => loadMistakeFormOptions(supabase, { workspaceId: ctx!.workspaceId, studentId: ctx!.studentId }),
  })
}

function useMistakeMutation<V, R extends { error?: string }>(
  run: (ctx: svc.StudentCtx, v: V) => Promise<R>,
  success?: string | ((v: V) => void),
  invalidate = true
) {
  const qc = useQueryClient()
  const ctx = useStudent().data
  return useMutation({
    mutationFn: async (v: V) => {
      if (!ctx) throw new Error('Öğrenci bilgisi yüklenemedi.')
      const r = await run(ctx, v)
      if (r.error) throw new Error(r.error)
      return r
    },
    onSuccess: (_r, v) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      if (typeof success === 'function') success(v)
      else if (success) toast.success(success)
      if (invalidate) void qc.invalidateQueries({ queryKey: ['student'] })
    },
    onError: (e: Error) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      toast.error(e.message)
    },
  })
}

/**
 * Yeni hata ÇEVRİMDIŞI ÇALIŞIR (P4): form burada doğrulanır (kuyrukta
 * sessizce reddedilmesin), sonra kayıt + fotoğraflar giden kutusuna yazılır
 * ve hemen gönderilmeye çalışılır. Kayıt kimliği cihazda üretilir: tekrar
 * gönderim kopya açmaz.
 */
export function useCreateMistake() {
  const qc = useQueryClient()
  const ctx = useStudent().data
  return useMutation({
    networkMode: 'always',
    mutationFn: async (v: { input: MistakeInput; photos: Uploaded[] }) => {
      if (!ctx) throw new Error('Öğrenci bilgisi yüklenemedi.')
      const parsed = mistakeInputSchema.safeParse(v.input)
      if (!parsed.success) throw new Error(firstIssue(parsed.error))
      return enqueueAndFlush(mistakeOp(ctx, v.input, v.photos))
    },
    onSuccess: queued => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      if (queued) toast.success('Hata kaydedildi; internet gelince deftere eklenecek.')
      else {
        toast.success('Hata deftere eklendi. İlk tekrarı bugün.')
        void qc.invalidateQueries({ queryKey: ['student'] })
      }
    },
    onError: (e: Error) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      toast.error(e.message)
    },
  })
}
// Tekrar oturumunda her kartta değil, oturum bitince yenilenir (web ile aynı).
export const useReviewMistake = () =>
  useMistakeMutation((_c, v: { id: string; result: 'knew' | 'missed' }) => svc.reviewMistake(supabase, v.id, v.result), undefined, false)
const useRestoreMistake = () => useMistakeMutation((c, id: string) => svc.setMistakeArchived(supabase, c, id, false), 'Geri alındı.')
/** Arşivdeki kayıt defterde listelenmez: geri alma, bildirim görünürken yapılır. */
export function useArchiveMistake() {
  const restore = useRestoreMistake()
  return useMistakeMutation((c, id: string) => svc.setMistakeArchived(supabase, c, id, true), (id: string) => toast.undo('Arşive taşındı.', () => restore.mutate(id)))
}
export const useDeleteMistake = () =>
  useMistakeMutation((c, id: string) => svc.deleteMistake(supabase, c, id), 'Kayıt silindi.')
export const useLogQuestions = () =>
  useMistakeMutation((c, input: QuestionLogInput) => svc.logQuestions(supabase, c, input))
export const useDeleteQuestionLog = () =>
  useMistakeMutation((c, id: string) => svc.deleteQuestionLog(supabase, c, id), 'Kayıt silindi.')
