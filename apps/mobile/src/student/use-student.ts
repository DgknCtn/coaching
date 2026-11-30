import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/auth/session'
import { supabase } from '@/lib/supabase'

// ÖĞRENCİ BAĞLAMI — web'in getStudentContext'iyle aynı: aktif alandaki,
// bu profile bağlı öğrenci kaydı (RLS altında).
export type StudentCtx = { studentId: string; workspaceId: string; fullName: string | null; examType: string | null }

export function useStudent() {
  const { state } = useAuth()
  const workspaceId = state.status === 'signedIn' && state.access.kind === 'ok' ? state.access.workspaceId : null
  const profileId = state.status === 'signedIn' ? state.profile.id : null
  return useQuery({
    queryKey: ['student', 'ctx', profileId, workspaceId],
    enabled: !!workspaceId && !!profileId,
    queryFn: async (): Promise<StudentCtx> => {
      const { data, error } = await supabase
        .from('students')
        .select('id, full_name, exam_type')
        .eq('profile_id', profileId!)
        .eq('workspace_id', workspaceId!)
        .maybeSingle()
      if (error) throw error
      if (!data) throw new Error('Öğrenci kaydı bulunamadı.')
      return {
        studentId: data.id as string,
        workspaceId: workspaceId!,
        fullName: (data.full_name as string | null) ?? null,
        examType: (data.exam_type as string | null) ?? null,
      }
    },
  })
}
