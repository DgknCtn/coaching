import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'

import { loadStudentBatches } from '@iz/shared/loaders/student-homework'
import {
  revertCompleted,
  submitCheckIn,
  submitHomeworkBatch,
  submitHomeworkItem,
  type ServiceResult,
} from '@iz/shared/services/student-homework'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'
import { useStudent } from './use-student'

// Okuma ve yazma web ile AYNI paylaşılan kodla (@iz/shared). Mobil yalnız
// kendi oturumunu verir; yetki RLS'te.

export function useStudentHomework() {
  const student = useStudent()
  const ctx = student.data
  return useQuery({
    queryKey: ['student', 'homework', ctx?.studentId],
    enabled: !!ctx,
    queryFn: () => loadStudentBatches(supabase, { workspaceId: ctx!.workspaceId, studentId: ctx!.studentId }),
  })
}

export function useOpenCheckIn() {
  const ctx = useStudent().data
  return useQuery({
    queryKey: ['student', 'checkin', ctx?.studentId],
    enabled: !!ctx,
    queryFn: async () => {
      // Web ile aynı: önce zamanı gelen bildirimler oluşturulur, sonra okunur.
      await supabase.rpc('ensure_student_check_ins', { p_workspace_id: ctx!.workspaceId })
      const { data, error } = await supabase
        .from('student_check_ins')
        .select('id, due_at')
        .eq('student_id', ctx!.studentId)
        .eq('status', 'pending')
        .lte('due_at', new Date().toISOString())
        .order('due_at', { ascending: true })
        .limit(1)
        .maybeSingle()
      if (error) throw error
      return (data as { id: string; due_at: string } | null) ?? null
    },
  })
}

function useStudentMutation<V>(run: (v: V) => Promise<ServiceResult>, success: (v: V) => string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: V) => {
      const res = await run(v)
      if (res.error) throw new Error(res.error)
      return v
    },
    onSuccess: v => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      toast.success(success(v))
      void qc.invalidateQueries({ queryKey: ['student'] })
    },
    onError: (e: Error) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      toast.error(e.message)
    },
  })
}

export const useSubmitItem = () =>
  useStudentMutation((id: string) => submitHomeworkItem(supabase, id), () => 'Onaya gönderildi.')
export const useRevertItem = () =>
  useStudentMutation((id: string) => revertCompleted(supabase, id), () => 'İşaret geri alındı.')
export const useSubmitBatch = () =>
  useStudentMutation((id: string) => submitHomeworkBatch(supabase, id), () => 'Kalanların hepsi onaya gönderildi.')
export const useSubmitCheckIn = () =>
  useStudentMutation(
    (v: { id: string; mood: string; message: string }) => submitCheckIn(supabase, v.id, v.mood, v.message),
    () => 'Durum bildirimin gönderildi.'
  )
