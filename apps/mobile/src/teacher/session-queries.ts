import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { loadWeekSessions, setSessionOutcome, type SessionStatus } from '@iz/shared/services/teacher-sessions'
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
