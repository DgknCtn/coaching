import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'

import { loadOverdueItems, loadPendingApprovals, loadPendingCheckIns } from '@iz/shared/loaders/teacher-approvals'
import * as approvals from '@iz/shared/services/teacher-approvals'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'
import { useTeacher } from './use-teacher'

// Onay kuyruğu ve işlemleri web ile AYNI paylaşılan koddan.
export function useApprovals(kind: 'approval' | 'overdue') {
  const t = useTeacher()
  return useQuery({
    queryKey: ['teacher', 'approvals', kind, t?.workspaceId],
    enabled: !!t,
    queryFn: () => (kind === 'approval' ? loadPendingApprovals(supabase, t!.workspaceId) : loadOverdueItems(supabase, t!.workspaceId)),
  })
}

export function usePendingCheckIns() {
  const t = useTeacher()
  return useQuery({
    queryKey: ['teacher', 'checkins', t?.workspaceId],
    enabled: !!t,
    queryFn: () => loadPendingCheckIns(supabase, t!.workspaceId),
  })
}

function useApprovalMutation<V>(run: (workspaceId: string, v: V) => Promise<approvals.ApprovalResult>, message: (r: approvals.ApprovalResult, v: V) => string) {
  const qc = useQueryClient()
  const t = useTeacher()
  return useMutation({
    mutationFn: async (v: V) => {
      if (!t) throw new Error('Çalışma alanı yüklenemedi.')
      const r = await run(t.workspaceId, v)
      if (r.error) throw new Error(r.error)
      return { r, v }
    },
    onSuccess: ({ r, v }) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      toast.success(message(r, v))
      void qc.invalidateQueries({ queryKey: ['teacher'] })
    },
    onError: (e: Error) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      toast.error(e.message)
    },
  })
}

export const useApproveItem = () => useApprovalMutation((ws, id: string) => approvals.approveItem(supabase, ws, id), () => 'Onaylandı.')
export const useRejectItem = () =>
  useApprovalMutation((ws, v: { id: string; note: string }) => approvals.rejectItem(supabase, ws, v.id, v.note), () => 'Öğrenciye geri gönderildi.')
export const useApproveSelected = () =>
  useApprovalMutation((_ws, ids: string[]) => approvals.approveSelected(supabase, ids), (r, ids) => `${r.approved ?? ids.length} çalışma onaylandı.`)
