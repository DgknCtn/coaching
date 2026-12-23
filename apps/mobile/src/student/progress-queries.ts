import { useQuery } from '@tanstack/react-query'
import { loadStudentProgress } from '@iz/shared/loaders/student-progress'
import { supabase } from '@/lib/supabase'
import { useStudent } from './use-student'

export const progressKey = (studentId: string | undefined) => ['student', 'progress', studentId]

/** Seri, palamut ve son 8 hafta (Haftam'ın sayacı, "Gün bitti", Ben). */
export function useStudentProgress() {
  const ctx = useStudent().data
  return useQuery({
    queryKey: progressKey(ctx?.studentId),
    enabled: !!ctx,
    queryFn: () => loadStudentProgress(supabase, { studentId: ctx!.studentId, workspaceId: ctx!.workspaceId }),
  })
}
