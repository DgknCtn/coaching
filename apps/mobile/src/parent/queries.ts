import { loadTeacherContact } from '@iz/shared/services/teacher-contact'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'

import { loadBookMap } from '@iz/shared/book-map'
import { loadParentStudent } from '@iz/shared/loaders/parent-overview'
import { loadParentWeek } from '@iz/shared/loaders/parent-week'
import { createPaymentNotice } from '@iz/shared/services/parent'
import { listParentNotes } from '@iz/shared/services/parent-notes'
import { useAuth } from '@/auth/session'
import { supabase } from '@/lib/supabase'
import { toast } from '@/ui/toast'

// VELİ — web /parent ile aynı kaynaklar (@iz/shared/loaders/parent-overview).
// Yalnız görüntüleme; tek yazma "Ödeme yaptım" bildirimi.

export type LinkedStudent = { id: string; full_name: string; exam_type: string | null; grade_level: string | null }

/** İçinde bulunulan ayın ilk günü, Europe/Istanbul takvimine göre (web ile aynı). */
export function currentMonthStart(): string {
  const ym = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit' }).format(new Date())
  return `${ym}-01`
}

export function currentMonthLabel(): string {
  return new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' }).format(new Date())
}

function useParentScope() {
  const { state } = useAuth()
  const workspaceId = state.status === 'signedIn' && state.access.kind === 'ok' ? state.access.workspaceId : null
  const profileId = state.status === 'signedIn' ? state.profile.id : null
  return { workspaceId, profileId }
}

/** Web getParentContext ile aynı: bu velinin aktif alandaki bağlı öğrencileri. */
export function useLinkedStudents() {
  const { workspaceId, profileId } = useParentScope()
  return useQuery({
    queryKey: ['parent', 'links', profileId, workspaceId],
    enabled: !!workspaceId && !!profileId,
    queryFn: async (): Promise<LinkedStudent[]> => {
      const { data, error } = await supabase
        .from('parent_student_links')
        .select('id, student_id, students(id, full_name, exam_type, grade_level)')
        .eq('parent_profile_id', profileId!)
        .eq('workspace_id', workspaceId!)
        .eq('status', 'active')
      if (error) throw error
      return ((data ?? []) as unknown as { students: LinkedStudent | LinkedStudent[] }[])
        .map(r => (Array.isArray(r.students) ? r.students[0] : r.students))
        .filter((s): s is LinkedStudent => !!s)
    },
  })
}

// Seçili çocuk sekmeler arasında ortak (birden çok bağlı öğrenci).
let selected: string | null = null
const listeners = new Set<() => void>()
export function setSelectedChild(id: string) {
  selected = id
  listeners.forEach(l => l())
}
export function useSelectedChild(children: LinkedStudent[] | undefined): LinkedStudent | null {
  const id = useSyncExternalStore(
    cb => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => selected
  )
  if (!children?.length) return null
  return children.find(c => c.id === id) ?? children[0]
}

export function useParentWeek(studentId: string | undefined) {
  const { workspaceId } = useParentScope()
  return useQuery({
    queryKey: ['parent', 'week', studentId, workspaceId],
    enabled: !!studentId && !!workspaceId,
    queryFn: () => loadParentWeek(supabase, { workspaceId: workspaceId!, studentId: studentId! }),
  })
}

/** Öğretmenin veliye notları. 200 uygulanmadıysa hata döner, bölüm çizilmez. */
export function useParentNotes(studentId: string | undefined) {
  return useQuery({
    queryKey: ['parent', 'notes', studentId],
    enabled: !!studentId,
    retry: false,
    meta: { persist: false },
    queryFn: () => listParentNotes(supabase, studentId!, 3),
  })
}

export function useParentStudent(studentId: string | undefined) {
  const { workspaceId } = useParentScope()
  return useQuery({
    queryKey: ['parent', 'student', studentId, workspaceId],
    enabled: !!studentId && !!workspaceId,
    // Ödeme durumu ve öğretmen adı içerir; cihaza kalıcı yazılmaz.
    meta: { persist: false },
    queryFn: () => loadParentStudent(supabase, { workspaceId: workspaceId!, studentId: studentId!, monthStart: currentMonthStart() }),
  })
}

export function useParentBookMap(studentId: string | undefined, bookId: string | undefined) {
  const { workspaceId } = useParentScope()
  return useQuery({
    queryKey: ['parent', 'book-map', studentId, bookId],
    enabled: !!studentId && !!bookId && !!workspaceId,
    queryFn: async () => {
      const [book] = await loadBookMap(supabase, { workspaceId: workspaceId!, studentId: studentId!, bookIds: [bookId!] })
      if (!book) return null
      const { data } = await supabase.from('video_watch_marks').select('section_id').eq('student_book_assignment_id', book.assignmentId)
      return { book, watchRows: (data ?? []) as { section_id: string | null }[] }
    },
  })
}

export function usePaymentNotice(children: LinkedStudent[] | undefined) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { studentId: string; note: string }) => {
      const r = await createPaymentNotice(supabase, (children ?? []).map(c => c.id), v.studentId, currentMonthStart(), v.note)
      if (r.error) throw new Error(r.error)
    },
    onSuccess: () => {
      toast.success('Bildiriminiz öğretmene iletildi.')
      void qc.invalidateQueries({ queryKey: ['parent'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

/** Öğretmenin adı ve açtıysa WhatsApp'ı. 201 uygulanmadıysa null, satır çizilmez. */
export function useTeacherContact(studentId: string) {
  return useQuery({
    queryKey: ['parent', 'teacher', studentId],
    retry: false,
    meta: { persist: false },
    queryFn: () => loadTeacherContact(supabase, studentId),
  })
}
