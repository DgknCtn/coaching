import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { loadStudentCurriculum } from '@iz/shared/loaders/student-curriculum'
import { assignBook, assignCurriculumTemplate, setCurriculumItemPassed } from '@iz/shared/services/teacher-books'
import { todayDateString } from '@iz/shared/homework-status'
import { loadBookExport, toCsv } from '@iz/shared/book-export'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'
import { useTeacher } from './use-teacher'

// KİTAPLAR VE MÜFREDAT (öğretmen) — web ile aynı servisler. Kitap yapısı
// ve şablon düzenleme web'de; telefonda atama ve "Geçildi" işareti.

export type BookRow = { id: string; title: string; subject: string | null; publisher: string | null; level_exam: string | null }

export function useWorkspaceBooks(search: string) {
  const t = useTeacher()
  return useQuery({
    queryKey: ['teacher', 'books', t?.workspaceId, search],
    enabled: !!t,
    queryFn: async () => {
      let q = supabase
        .from('books')
        .select('id, title, subject, publisher, level_exam')
        .eq('workspace_id', t!.workspaceId)
        .neq('status', 'archived')
        .order('title')
        .limit(200)
      const term = search.replace(/[%,()]/g, ' ').trim()
      if (term) q = q.or(`title.ilike.%${term}%,publisher.ilike.%${term}%`)
      const { data, error } = await q
      if (error) throw error
      return (data ?? []) as BookRow[]
    },
  })
}

export function useTeacherCurriculum(studentId: string | undefined, scope: string | null) {
  const t = useTeacher()
  return useQuery({
    queryKey: ['teacher', 'curriculum', studentId, scope],
    enabled: !!t && !!studentId,
    // Durumlar Map; kalıcı önbelleğe yazılamaz.
    meta: { persist: false },
    queryFn: () => loadStudentCurriculum(supabase, { workspaceId: t!.workspaceId, studentId: studentId! }, scope),
  })
}

export function useCurriculumTemplates() {
  const t = useTeacher()
  return useQuery({
    queryKey: ['teacher', 'templates', t?.workspaceId],
    enabled: !!t,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('curriculum_templates')
        .select('id, name, academic_scopes(name)')
        .eq('workspace_id', t!.workspaceId)
        .eq('active', true)
        .order('name')
      if (error) throw error
      return ((data ?? []) as unknown as { id: string; name: string; academic_scopes: { name: string } | { name: string }[] | null }[]).map(r => ({
        id: r.id,
        name: r.name,
        scope: (Array.isArray(r.academic_scopes) ? r.academic_scopes[0]?.name : r.academic_scopes?.name) ?? null,
      }))
    },
  })
}

function useOp<V>(run: (v: V) => Promise<{ error?: string }>, success?: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: V) => {
      const r = await run(v)
      if (r.error) throw new Error(r.error)
    },
    onSuccess: () => {
      void Haptics.selectionAsync()
      if (success) toast.success(success)
      void qc.invalidateQueries({ queryKey: ['teacher'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

export function useAssignBook() {
  const t = useTeacher()
  return useOp((v: { studentId: string; bookId: string }) => assignBook(supabase, { workspaceId: t!.workspaceId }, { ...v, scopeId: null }), 'Kitap atandı.')
}

export const useAssignTemplate = () =>
  useOp((v: { studentId: string; templateId: string }) => assignCurriculumTemplate(supabase, { ...v, startDate: todayDateString() }), 'Akış kuruldu.')

export const useSetPassed = () => useOp((v: { itemId: string; passed: boolean }) => setCurriculumItemPassed(supabase, v.itemId, v.passed))

/** Kitap havuzu yedeği (CSV) — cihazda üretilir ve paylaşım sayfasıyla verilir. */
export function useExportBooks() {
  const t = useTeacher()
  return useMutation({
    mutationFn: async () => {
      const books = await loadBookExport(supabase, t!.workspaceId)
      const file = new File(Paths.cache, `kitap-havuzu-${todayDateString()}.csv`)
      if (file.exists) file.delete()
      file.create()
      // BOM: Excel'in UTF-8 Türkçe karakterleri doğru açması için.
      file.write('\uFEFF' + toCsv(books))
      if (!(await Sharing.isAvailableAsync())) throw new Error('Bu cihazda dosya paylaşımı kullanılamıyor.')
      await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Kitap havuzu yedeği', UTI: 'public.comma-separated-values-text' })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}
