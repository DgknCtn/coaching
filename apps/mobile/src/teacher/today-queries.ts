import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { loadTeacherToday, markDayNoteSeen } from '@iz/shared/loaders/teacher-today'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'
import { useTeacher } from './use-teacher'

export function useTeacherToday() {
  const t = useTeacher()
  return useQuery({
    queryKey: ['teacher', 'today', t?.workspaceId],
    enabled: !!t,
    // Öğrenci gün notlarını içerir; cihaza kalıcı yazılmaz.
    meta: { persist: false },
    queryFn: () => loadTeacherToday(supabase, t!.workspaceId),
  })
}

export function useMarkNoteSeen() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const r = await markDayNoteSeen(supabase, id)
      if (r.error) throw new Error(r.error)
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['teacher', 'today'] }),
    onError: (e: Error) => toast.error(e.message),
  })
}
