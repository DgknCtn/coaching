import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'

import { loadMistakeData, loadMistakeFormOptions } from '@iz/shared/mistakes/load'
import type { MistakeInput, QuestionLogInput } from '@iz/shared/mistakes/schema'
import * as svc from '@iz/shared/services/student-mistakes'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'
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
    queryFn: () => loadMistakeData(supabase, { workspaceId: ctx!.workspaceId, studentId: ctx!.studentId }),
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
  success?: string,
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
    onSuccess: () => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      if (success) toast.success(success)
      if (invalidate) void qc.invalidateQueries({ queryKey: ['student'] })
    },
    onError: (e: Error) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      toast.error(e.message)
    },
  })
}

export const useCreateMistake = () =>
  useMistakeMutation((c, input: MistakeInput) => svc.createMistake(supabase, c, input), 'Hata deftere eklendi. İlk tekrarı bugün.')
// Tekrar oturumunda her kartta değil, oturum bitince yenilenir (web ile aynı).
export const useReviewMistake = () =>
  useMistakeMutation((_c, v: { id: string; result: 'knew' | 'missed' }) => svc.reviewMistake(supabase, v.id, v.result), undefined, false)
export const useArchiveMistake = () =>
  useMistakeMutation((c, id: string) => svc.setMistakeArchived(supabase, c, id, true), 'Arşive taşındı.')
export const useDeleteMistake = () =>
  useMistakeMutation((c, id: string) => svc.deleteMistake(supabase, c, id), 'Kayıt silindi.')
export const useLogQuestions = () =>
  useMistakeMutation((c, input: QuestionLogInput) => svc.logQuestions(supabase, c, input), 'Soru sayın kaydedildi.')
export const useDeleteQuestionLog = () =>
  useMistakeMutation((c, id: string) => svc.deleteQuestionLog(supabase, c, id), 'Kayıt silindi.')
