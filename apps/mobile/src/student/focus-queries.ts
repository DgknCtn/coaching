import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { deleteFocusSession, loadFocusReport, recordFocusSession, type FocusInput } from '@iz/shared/focus'
import { todayDateString } from '@iz/shared/homework-status'
import { addTaskMinutes } from '@iz/shared/services/student-haftam'
import { supabase } from '@/lib/supabase'
import { useStudent } from './use-student'

type Input = FocusInput & { id: string; taskId?: string }

export function useFocusReport() {
  const ctx = useStudent().data
  return useQuery({
    queryKey: ['student', 'focus', ctx?.studentId],
    enabled: !!ctx,
    queryFn: () => loadFocusReport(supabase, ctx!.studentId, todayDateString()),
  })
}

function useFocusMutation<V>(run: (ctx: { studentId: string; workspaceId: string }, v: V) => Promise<{ error?: string }>) {
  const qc = useQueryClient()
  const ctx = useStudent().data
  return useMutation({
    // Çevrimdışında beklemesin: hata hemen görünür, dakika cihazda kalır.
    networkMode: 'always',
    mutationFn: async (v: V) => {
      if (!ctx) throw new Error('Öğrenci bilgisi yüklenemedi.')
      const res = await run(ctx, v)
      if (res.error) throw new Error(res.error)
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['student'] }),
  })
}

export const useRecordFocus = () =>
  useFocusMutation<Input>(async (ctx, v) => {
    const res = await recordFocusSession(supabase, ctx, v)
    if (res.success && v.taskId) await addTaskMinutes(supabase, v.taskId, v.minutes)
    return res
  })

export const useDeleteFocus = () =>
  useFocusMutation<{ id: string; minutes: number; taskId?: string }>(async (ctx, v) => {
    const res = await deleteFocusSession(supabase, ctx, v.id)
    if (res.success && v.taskId) await addTaskMinutes(supabase, v.taskId, -v.minutes)
    return res
  })
