import { loadTeacherStudents } from '@iz/shared/loaders/teacher-students'
import { supabase } from '@/lib/supabase'
import { useTeacher } from './use-teacher'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { loadPendingApprovals } from '@iz/shared/loaders/teacher-approvals'
import { loadStudentBatches } from '@iz/shared/loaders/student-homework'
import * as notes from '@iz/shared/services/teacher-notes'
import { toast } from '@/ui/toast'
export function useTeacherStudents() {
  const t = useTeacher()
  return useQuery({
    queryKey: ['teacher', 'students', t?.workspaceId],
    enabled: !!t,
    queryFn: () => loadTeacherStudents(supabase, t!.workspaceId),
  })
}


// ÖĞRENCİ DETAYI — web öğrenci sayfasıyla aynı kaynaklar (RLS altında).
export function useStudentDetail(studentId: string | undefined) {
  const t = useTeacher()
  return useQuery({
    queryKey: ['teacher', 'student', studentId, t?.workspaceId],
    enabled: !!t && !!studentId,
    queryFn: async () => {
      const ws = t!.workspaceId
      const [studentRes, weeklyRes, notesRes, approvals, homework] = await Promise.all([
        supabase.from('students').select('id, full_name, exam_type, grade_level, status').eq('id', studentId!).eq('workspace_id', ws).maybeSingle(),
        supabase.from('student_weekly_homework_summary_view').select('*').eq('student_id', studentId!).eq('workspace_id', ws).maybeSingle(),
        supabase
          .from('academic_notes')
          .select('id, note_text, pinned, created_at, profiles(full_name)')
          .eq('student_id', studentId!)
          .eq('workspace_id', ws)
          .order('created_at', { ascending: false })
          .limit(100),
        loadPendingApprovals(supabase, ws, studentId),
        loadStudentBatches(supabase, { workspaceId: ws, studentId: studentId! }),
      ])
      if (studentRes.error) throw studentRes.error
      return {
        student: studentRes.data as { id: string; full_name: string; exam_type: string | null; grade_level: string | null; status: string } | null,
        weekly: (weeklyRes.data ?? null) as Record<string, number | null> | null,
        notes: ((notesRes.data ?? []) as { id: string; note_text: string; pinned: boolean; created_at: string }[]),
        approvals,
        homework,
      }
    },
    // Öğretmen notları cihaza kalıcı yazılmaz.
    meta: { persist: false },
  })
}

function useNoteMutation<V>(run: (v: V) => Promise<notes.NoteResult>, message: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: V) => {
      const r = await run(v)
      if (r.error) throw new Error(r.error)
    },
    onSuccess: () => {
      void Haptics.selectionAsync()
      toast.success(message)
      void qc.invalidateQueries({ queryKey: ['teacher', 'student'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}
export const useAddNote = () =>
  useNoteMutation((v: { studentId: string; text: string; pinned: boolean }) => notes.addAcademicNote(supabase, v.studentId, v.text, v.pinned), 'Not eklendi.')
export const usePinNote = () =>
  useNoteMutation((v: { id: string; pinned: boolean }) => notes.setAcademicNotePinned(supabase, v.id, v.pinned), 'Not güncellendi.')
export const useDeleteNote = () => useNoteMutation((id: string) => notes.deleteAcademicNote(supabase, id), 'Not silindi.')
