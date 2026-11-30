import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { loadBookMap } from '@iz/shared/book-map'
import { markVideoWatched } from '@iz/shared/services/student-homework'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'
import { useStudent } from './use-student'

// Kitap ilerlemesi ve kitap haritası web ile AYNI kaynaklardan
// (student_book_progress_view, @iz/shared/book-map). Salt okunur; tek yazma
// video işareti (öğretmen onayı gerekmez, R4 §6).

export type BookProgress = { book_id: string; book_title: string; subject: string | null; completion_percentage: number | null }

export function useBookProgress() {
  const ctx = useStudent().data
  return useQuery({
    queryKey: ['student', 'books', ctx?.studentId],
    enabled: !!ctx,
    queryFn: async (): Promise<BookProgress[]> => {
      const { data, error } = await supabase
        .from('student_book_progress_view')
        .select('book_id, book_title, subject, completion_percentage')
        .eq('student_id', ctx!.studentId)
        .eq('workspace_id', ctx!.workspaceId)
      if (error) throw error
      return (data ?? []) as BookProgress[]
    },
  })
}

export function useBookMap(bookId: string | undefined) {
  const ctx = useStudent().data
  return useQuery({
    queryKey: ['student', 'book-map', ctx?.studentId, bookId],
    enabled: !!ctx && !!bookId,
    queryFn: async () => {
      const [book] = await loadBookMap(supabase, { workspaceId: ctx!.workspaceId, studentId: ctx!.studentId, bookIds: [bookId!] })
      if (!book) return null
      const { data: watchRows } = await supabase
        .from('video_watch_marks')
        .select('section_id')
        .eq('student_book_assignment_id', book.assignmentId)
      return { book, watchRows: (watchRows ?? []) as { section_id: string | null }[] }
    },
  })
}

export function useMarkVideo() {
  const qc = useQueryClient()
  const ctx = useStudent().data
  return useMutation({
    mutationFn: async (v: { assignmentId: string; sectionId: string | null }) => {
      const r = await markVideoWatched(supabase, { workspaceId: ctx!.workspaceId, studentId: ctx!.studentId }, v.assignmentId, v.sectionId)
      if (r.error) throw new Error(r.error)
    },
    onSuccess: () => {
      toast.success('İzledin olarak işaretlendi.')
      void qc.invalidateQueries({ queryKey: ['student', 'book-map'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}
