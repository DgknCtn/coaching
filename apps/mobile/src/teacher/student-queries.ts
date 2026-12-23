import { loadFocusReport } from '@iz/shared/focus'
import { todayDateString } from '@iz/shared/homework-status'
import { loadTeacherStudents } from '@iz/shared/loaders/teacher-students'
import { supabase } from '@/lib/supabase'
import { useTeacher } from './use-teacher'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { addParentNote, deleteParentNote, listParentNotes } from '@iz/shared/services/parent-notes'
import { loadHaftamView } from '@iz/shared/loaders/haftam'
import { loadPendingApprovals } from '@iz/shared/loaders/teacher-approvals'
import { loadStudentBatches } from '@iz/shared/loaders/student-homework'
import * as notes from '@iz/shared/services/teacher-notes'
import * as students from '@iz/shared/services/teacher-students'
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
      const [studentRes, weeklyRes, notesRes, approvals, homework, booksRes, week, focus] = await Promise.all([
        supabase.from('students').select('id, full_name, exam_type, grade_level, status, phone, guardian_phone').eq('id', studentId!).eq('workspace_id', ws).maybeSingle(),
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
        supabase
          .from('student_book_progress_view')
          .select('book_id, book_title, subject, completion_percentage')
          .eq('student_id', studentId!)
          .eq('workspace_id', ws)
          .order('book_title'),
        // Haftanın izi öğrencinin gördüğüyle aynı; okunamazsa sayfa yine açılır.
        loadHaftamView(supabase, { studentId: studentId!, workspaceId: ws }).catch(() => null),
        loadFocusReport(supabase, studentId!, todayDateString()).catch(() => null),
      ])
      if (studentRes.error) throw studentRes.error
      return {
        student: studentRes.data as { id: string; full_name: string; exam_type: string | null; grade_level: string | null; status: string; phone: string | null; guardian_phone: string | null } | null,
        weekly: (weeklyRes.data ?? null) as Record<string, number | null> | null,
        notes: ((notesRes.data ?? []) as { id: string; note_text: string; pinned: boolean; created_at: string }[]),
        approvals,
        homework,
        books: (booksRes.data ?? []) as { book_id: string; book_title: string; subject: string | null; completion_percentage: number | null }[],
        week,
        focus: focus?.available ? focus : null,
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
/** Veliye açık notlar (200). Tablo henüz yoksa hata döner, bölüm çizilmez. */
export function useStudentParentNotes(studentId: string) {
  return useQuery({ queryKey: ['teacher', 'parent-notes', studentId], retry: false, meta: { persist: false }, queryFn: () => listParentNotes(supabase, studentId, 20) })
}
export function useAddParentNote() {
  const t = useTeacher()
  return useNoteMutation((v: { studentId: string; text: string }) => addParentNote(supabase, { workspaceId: t?.workspaceId ?? '', authorId: t?.profileId ?? '', ...v }), 'Not veliye açıldı.')
}
export const useDeleteParentNote = () => useNoteMutation((id: string) => deleteParentNote(supabase, id), 'Not silindi.')
export const useAddNote = () =>
  useNoteMutation((v: { studentId: string; text: string; pinned: boolean }) => notes.addAcademicNote(supabase, v.studentId, v.text, v.pinned), 'Not eklendi.')
export const usePinNote = () =>
  useNoteMutation((v: { id: string; pinned: boolean }) => notes.setAcademicNotePinned(supabase, v.id, v.pinned), 'Not güncellendi.')
export const useDeleteNote = () => useNoteMutation((id: string) => notes.deleteAcademicNote(supabase, id), 'Not silindi.')

// ÖĞRENCİ OLUŞTUR / DÜZENLE / ARŞİVLE — kural web ile ortak
// (@iz/shared/services/teacher-students), RLS altında.
function useStudentMutation<V, R>(run: (v: V) => Promise<{ error?: string } & R>, message: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: V) => {
      const r = await run(v)
      if (r.error) throw new Error(r.error)
      return r
    },
    onSuccess: () => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      if (message) toast.success(message)
      void qc.invalidateQueries({ queryKey: ['teacher'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

export function useCreateStudent() {
  const t = useTeacher()
  return useStudentMutation(
    (v: { input: students.StudentInput; services: string[] }) =>
      students.createStudent(supabase, { workspaceId: t!.workspaceId, profileId: t!.profileId }, v.input, v.services),
    'Öğrenci eklendi.'
  )
}

export function useUpdateStudent() {
  const t = useTeacher()
  return useStudentMutation(
    (v: { id: string; input: students.StudentInput }) => students.updateStudent(supabase, { workspaceId: t!.workspaceId }, v.id, v.input),
    'Öğrenci güncellendi.'
  )
}

/** Arşivle — ekran 5 sn "Geri al" toast'u gösterir (geri al = restore). */
export function useArchiveStudent() {
  const t = useTeacher()
  return useStudentMutation((id: string) => students.archiveStudent(supabase, { workspaceId: t!.workspaceId }, id), '')
}

export function useRestoreStudent() {
  const t = useTeacher()
  return useStudentMutation((id: string) => students.restoreStudent(supabase, { workspaceId: t!.workspaceId }, id), 'Öğrenci arşivden çıkarıldı.')
}

/** Düzenleme formu için tam kayıt. */
type EditStudent = {
  id: string
  full_name: string
  email: string | null
  phone: string | null
  guardian_phone: string | null
  grade_level: string | null
  exam_type: string | null
  lesson_type: string | null
  status: string
  /** Revize 3.2 S4: öğretmene özel profil (198); yoksa null. */
  profile: Awaited<ReturnType<typeof students.loadTeacherProfile>>
}

/** Düzenleme formu için tam kayıt (+ öğretmene özel profil). */
export function useStudentForEdit(studentId: string | undefined) {
  const t = useTeacher()
  return useQuery({
    queryKey: ['teacher', 'student-edit', studentId, t?.workspaceId],
    enabled: !!t && !!studentId,
    meta: { persist: false },
    queryFn: async (): Promise<EditStudent | null> => {
      const { data, error } = await supabase
        .from('students')
        .select('id, full_name, email, phone, guardian_phone, grade_level, exam_type, lesson_type, status')
        .eq('id', studentId!)
        .eq('workspace_id', t!.workspaceId)
        .maybeSingle()
      if (error) throw error
      if (!data) return null
      const profile = await students.loadTeacherProfile(supabase, studentId!)
      return { ...(data as Omit<EditStudent, 'profile'>), profile }
    },
  })
}
