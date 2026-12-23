import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { loadHomeworkNew } from '@iz/shared/loaders/homework-new'
import { ensureFirstWeek, publishHomework, type HomeworkItemInput } from '@iz/shared/services/teacher-homework'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'
import { useTeacher } from './use-teacher'

export function useHomeworkNew(studentId: string | undefined) {
  const t = useTeacher()
  return useQuery({
    queryKey: ['teacher', 'homework-new', studentId],
    enabled: !!t && !!studentId,
    queryFn: () => loadHomeworkNew(supabase, { workspaceId: t!.workspaceId, studentId: studentId! }),
  })
}

export function usePublishHomework() {
  const t = useTeacher()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { termId: string; studentId: string; dueDate: string; dueAt?: string; firstWeek?: boolean; items: HomeworkItemInput[]; note?: string; titleSuffix?: string }) => {
      if (!t) throw new Error('Çalışma alanı yüklenemedi.')
      if (v.firstWeek) await ensureFirstWeek(supabase, v)
      const r = await publishHomework(supabase, t.workspaceId, { ...v, workspaceId: t.workspaceId })
      if (r.error) throw new Error(r.error)
      return r
    },
    onSuccess: r => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      // Haftaya bağlanmadıysa nedeni ayrı söylenir (web ile aynı metin).
      toast.success(r.flowWarning ?? 'Ödev yayınlandı.')
      void qc.invalidateQueries({ queryKey: ['teacher'] })
    },
    onError: (e: Error) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      toast.error(e.message)
    },
  })
}
