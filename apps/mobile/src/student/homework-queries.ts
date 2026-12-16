import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'

import { loadStudentBatches } from '@iz/shared/loaders/student-homework'
import {
  revertCompleted,
  submitCheckIn,
  type ServiceResult,
} from '@iz/shared/services/student-homework'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'
import type { OutboxOp } from '@/lib/outbox'
import { batchOp, enqueueAndFlush, itemOp } from './outbox-sync'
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

/** Teslim ÇEVRİMDIŞI ÇALIŞIR (P4): giden kutusuna yazılır, hemen denenir. */
function useQueuedSubmit<V>(build: (owner: string, v: V) => OutboxOp, sent: string) {
  const qc = useQueryClient()
  const ctx = useStudent().data
  return useMutation({
    networkMode: 'always',
    mutationFn: async (v: V) => {
      if (!ctx) throw new Error('Öğrenci bilgisi yüklenemedi.')
      return enqueueAndFlush(build(ctx.studentId, v))
    },
    onSuccess: queued => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      if (queued) toast.success('Bağlantı yok; internet gelince gönderilecek.')
      else {
        toast.success(sent)
        void qc.invalidateQueries({ queryKey: ['student'] })
      }
    },
    onError: (e: Error) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      toast.error(e.message)
    },
  })
}

export const useSubmitItem = () =>
  useQueuedSubmit((owner, v: { id: string; label: string }) => itemOp(owner, v.id, v.label), 'Onaya gönderildi.')
export const useRevertItem = () =>
  useStudentMutation((id: string) => revertCompleted(supabase, id), () => 'İşaret geri alındı.')
export const useSubmitBatch = () =>
  useQueuedSubmit(
    (owner, v: { id: string; itemIds: string[]; label: string }) => batchOp(owner, v.id, v.itemIds, v.label),
    'Kalanların hepsi onaya gönderildi.'
  )
export const useSubmitCheckIn = () =>
  useStudentMutation(
    (v: { id: string; mood: string; message: string }) => submitCheckIn(supabase, v.id, v.mood, v.message),
    () => 'Durum bildirimin gönderildi.'
  )
