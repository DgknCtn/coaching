import { useQuery } from '@tanstack/react-query'

import { loadStudentBatches } from '@iz/shared/loaders/student-homework'
import { supabase } from '@/lib/supabase'
import { useStudent } from './use-student'

// Okuma web ile AYNI paylaşılan kodla (@iz/shared). Mobil yalnız kendi
// oturumunu verir; yetki RLS'te. Teslim ve geri alma haftam-queries'te.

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

// Durum bildirimi çevrimdışı çalışır: tanım haftam-queries'te (giden kutusu).
export { useSubmitCheckIn } from './haftam-queries'
