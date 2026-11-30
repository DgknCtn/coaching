import { useQuery } from '@tanstack/react-query'
import { loadStudentCurriculum } from '@iz/shared/loaders/student-curriculum'
import { loadProtectionPoolData } from '@iz/shared/protection-pool-rows'
import { supabase } from '@/lib/supabase'
import { useStudent } from './use-student'

// Akademik akış ve tekrar havuzu: web ile aynı yükleyiciler, salt okunur.
export function useCurriculum(scopeId: string | null) {
  const ctx = useStudent().data
  return useQuery({
    queryKey: ['student', 'curriculum', ctx?.studentId, scopeId],
    enabled: !!ctx,
    queryFn: () => loadStudentCurriculum(supabase, { workspaceId: ctx!.workspaceId, studentId: ctx!.studentId }, scopeId),
  })
}

export function useProtectionPool(scopeId: string | null) {
  const ctx = useStudent().data
  return useQuery({
    queryKey: ['student', 'pool', ctx?.studentId, scopeId],
    enabled: !!ctx,
    queryFn: () =>
      loadProtectionPoolData(supabase, { workspaceId: ctx!.workspaceId, studentId: ctx!.studentId, requestedScopeId: scopeId ?? undefined }),
  })
}
