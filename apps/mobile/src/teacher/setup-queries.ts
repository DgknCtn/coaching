import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { copyLibraryBook, listLibraryBooks, suggestBooks, type LibraryBook } from '@iz/shared/services/book-library'
import { assignBook } from '@iz/shared/services/teacher-books'
import { todayDateString } from '@iz/shared/homework-status'
import { ensureFirstTerm } from '@iz/shared/services/teacher-settings'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'
import { useTeacher } from './use-teacher'

// İLK HAFTA kurulumunun verisi. Adım saklanmaz, buradaki sayılardan bulunur.

export type SuggestedBook = LibraryBook & { /** Ortak kütüphaneden; seçilince havuza kopyalanır. */ library: boolean }

export function useFirstWeek() {
  const t = useTeacher()
  return useQuery({
    queryKey: ['teacher', 'first-week', t?.workspaceId],
    enabled: !!t,
    meta: { persist: false },
    queryFn: async () => {
      const first = await supabase.from('students').select('id, full_name, exam_type').eq('workspace_id', t!.workspaceId).order('created_at').limit(1).maybeSingle()
      if (first.error) throw first.error
      const student = first.data as { id: string; full_name: string; exam_type: string | null } | null
      if (!student) return { student: null, books: 0, homework: 0 }
      const count = (table: 'student_book_assignments' | 'homework_batches') => supabase.from(table).select('*', { count: 'exact', head: true }).eq('student_id', student.id)
      const [books, homework] = await Promise.all([count('student_book_assignments'), count('homework_batches')])
      const err = books.error ?? homework.error
      if (err) throw err
      return { student, books: books.count ?? 0, homework: homework.count ?? 0 }
    },
  })
}

/** Öğretmenin kendi havuzu önce, ardından kütüphane. */
export function useSuggestedBooks(exam: string | null, enabled: boolean) {
  const t = useTeacher()
  return useQuery({
    queryKey: ['teacher', 'suggested-books', t?.workspaceId, exam],
    enabled: !!t && enabled,
    meta: { persist: false },
    queryFn: async (): Promise<SuggestedBook[]> => {
      const [own, library] = await Promise.all([
        supabase.from('books').select('id, title, subject, publisher, level_exam').eq('workspace_id', t!.workspaceId).eq('status', 'active').order('title').limit(50),
        listLibraryBooks(supabase),
      ])
      if (own.error) throw own.error
      const mine = suggestBooks(own.data as LibraryBook[], exam).map(b => ({ ...b, library: false }))
      return [...mine, ...suggestBooks(library, exam).map(b => ({ ...b, library: true }))].slice(0, 6)
    },
  })
}

/** Kitabı (gerekirse kopyalayıp) öğrenciye atar. */
export function usePickFirstBook() {
  const t = useTeacher()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ studentId, book }: { studentId: string; book: SuggestedBook }) => {
      let bookId = book.id
      if (book.library) {
        const copy = await copyLibraryBook(supabase, t!.workspaceId, book.id)
        if (copy.error !== undefined) throw new Error(copy.error)
        bookId = copy.bookId
      }
      const term = await ensureFirstTerm(supabase, t!, todayDateString())
      if (term.error) throw new Error(term.error)
      const r = await assignBook(supabase, { workspaceId: t!.workspaceId }, { studentId, bookId, scopeId: null })
      if (r.error) throw new Error(r.error)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['teacher'] }),
    onError: (e: Error) => toast.error(e.message),
  })
}
