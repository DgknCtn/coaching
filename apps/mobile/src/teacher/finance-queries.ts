import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { loadFinanceOverview, loadStudentFinance } from '@iz/shared/loaders/teacher-finance'
import { addPayment, deletePaymentNotice, paymentV2Schema } from '@iz/shared/services/teacher-finance'
import type { z } from 'zod'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'
import { useTeacher } from './use-teacher'

// FİNANS — yalnız sahip (066). Web ile aynı defter ve aynı cari hesap
// hesabı. Hassas veri: önbelleğe yazılmaz (meta.persist=false).

/** 125000 → "1.250,00 TL" */
export function formatTl(kurus: number): string {
  return `${(kurus / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`
}

export function useFinanceOverview(month: string) {
  const t = useTeacher()
  return useQuery({
    queryKey: ['teacher', 'finance', t?.workspaceId, month],
    enabled: t?.role === 'owner',
    meta: { persist: false },
    queryFn: () => loadFinanceOverview(supabase, t!.workspaceId, month),
  })
}

export function useStudentFinance(studentId: string | undefined, month: string) {
  const t = useTeacher()
  return useQuery({
    queryKey: ['teacher', 'finance-student', studentId, month],
    enabled: t?.role === 'owner' && !!studentId,
    meta: { persist: false },
    queryFn: () => loadStudentFinance(supabase, t!.workspaceId, studentId!, month),
  })
}

function useFinanceOp<V>(run: (role: string, v: V) => Promise<{ error?: string }>, success: string) {
  const t = useTeacher()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: V) => {
      const r = await run(t?.role ?? '', v)
      if (r.error) throw new Error(r.error)
    },
    onSuccess: () => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      toast.success(success)
      void qc.invalidateQueries({ queryKey: ['teacher'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

export const useAddPayment = () =>
  useFinanceOp((role, v: z.input<typeof paymentV2Schema>) => addPayment(supabase, { role }, v), 'Tahsilat kaydedildi.')
export const useDeleteNotice = () => useFinanceOp((role, id: string) => deletePaymentNotice(supabase, { role }, id), 'Bildirim silindi.')
