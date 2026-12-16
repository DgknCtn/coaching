import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import {
  createAdhocSession,
  deleteAdhocSession,
  loadBookableServices,
  loadWeekSessions,
  moveActiveFlowDue,
  rescheduleSession,
  setSessionOutcome,
  type FlowDueProposal,
  type SessionStatus,
} from '@iz/shared/services/teacher-sessions'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'
import { useTeacher } from './use-teacher'

export function useWeekSessions(week: string) {
  const t = useTeacher()
  return useQuery({
    queryKey: ['teacher', 'sessions', t?.workspaceId, week],
    enabled: !!t,
    queryFn: () => loadWeekSessions(supabase, t!.workspaceId, week),
  })
}

const LABEL: Record<SessionStatus, string> = { yapildi: 'Yapıldı olarak işaretlendi.', yapilmadi: 'Yapılmadı olarak işaretlendi.', iptal: 'İptal edildi.', planlandi: 'Plana geri alındı.' }

export function useSessionOutcome() {
  const t = useTeacher()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { studentId: string; sessionId: string; status: SessionStatus; reason?: string }) => {
      const r = await setSessionOutcome(supabase, t!.workspaceId, {
        studentId: v.studentId,
        sessionId: v.sessionId,
        status: v.status,
        details: v.reason ? { cancelReason: v.reason } : undefined,
      })
      if (r.error) throw new Error(r.error)
      return v
    },
    onSuccess: v => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      toast.success(LABEL[v.status])
      void qc.invalidateQueries({ queryKey: ['teacher'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

// ─── TAŞI / EKLE (kural web ile ortak: @iz/shared/services/teacher-sessions) ───
function useSessionWrite<V, R>(run: (workspaceId: string, v: V) => Promise<{ error?: string } & R>, message: string) {
  const t = useTeacher()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: V) => {
      const r = await run(t!.workspaceId, v)
      if (r.error) throw new Error(r.error)
      return r
    },
    onSuccess: () => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      if (message) toast.success(message)
      void qc.invalidateQueries({ queryKey: ['teacher'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

/** Tek seferlik tarih değişikliği. Sonuçtaki `moveDue` ekranda SORULUR. */
export const useReschedule = () =>
  useSessionWrite(
    (workspaceId, v: { studentId: string; sessionId: string; newAtIso: string; note?: string }) => rescheduleSession(supabase, { workspaceId }, v),
    'Plan değişti; ilk plan geçmişte korunuyor.'
  )

export const useMoveFlowDue = () =>
  useSessionWrite(
    (workspaceId, v: { studentId: string; flowId: string; dueAtIso: string }) => moveActiveFlowDue(supabase, { workspaceId }, v),
    'Haftanın son teslimi de taşındı.'
  )

export const useCreateAdhoc = () =>
  useSessionWrite(
    (workspaceId, v: { studentId: string; serviceId: string; plannedAtIso: string; isExtra: boolean; durationMinutes?: number | null; note?: string }) =>
      createAdhocSession(supabase, { workspaceId }, v),
    ''
  )

export const useDeleteAdhoc = () =>
  useSessionWrite((_w, v: { studentId: string; sessionId: string }) => deleteAdhocSession(supabase, v), 'Oturum silindi.')

export function useBookableServices(enabled: boolean) {
  const t = useTeacher()
  return useQuery({
    queryKey: ['teacher', 'bookable-services', t?.workspaceId],
    enabled: !!t && enabled,
    queryFn: () => loadBookableServices(supabase, t!.workspaceId),
  })
}

export type { FlowDueProposal }
