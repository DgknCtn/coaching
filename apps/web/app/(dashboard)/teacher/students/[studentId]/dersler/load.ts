import type { SupabaseClient } from '@supabase/supabase-js'
import { loadStudentScopes, loadWorkspaceScopes, type StudentScope } from '@/lib/student-scopes'
import { loadStudentCourses, loadStudentTasks } from '@/lib/academic-tasks-load'
import type { AcademicTask } from '@/lib/academic-tasks'

// Dersler ekranlarının ortak verisi (M1.0-03 §2).

export interface CourseView {
  scopeId: string
  name: string
  levelExam: string | null
  active: boolean
  /** Revize 3.2 S1: öğrenciye özel düzen (0 sol, 1 sağ); hiç dokunulmadıysa null. */
  layoutCol?: number | null
  layoutPos?: number | null
}

export interface CoursesData {
  courses: CourseView[]
  tasks: AcademicTask[]
  /** Revize 3.2 S3: toplam (aktif + bekleyen) ve yalnız aktif. */
  resourceCount: Map<string, { total: number; active: number }>
  /** Alanı atanmamış kaynaklar: Dersler'de hiç görünmüyordu (S3 ek). */
  unassignedBooks: { bookId: string; title: string }[]
  workspaceScopes: StudentScope[]
  activeFlow: { id: string; dueAt: string } | null
  /** Aktif haftada yayınlanmış plan (kitap ödevi veya görev) var mı? */
  planPublished: boolean
}

export async function loadCoursesData(
  supabase: SupabaseClient,
  { workspaceId, studentId }: { workspaceId: string; studentId: string }
): Promise<CoursesData> {
  const [pool, union, workspaceScopes, { data: assignments }, { data: flow }] = await Promise.all([
    loadStudentCourses(supabase, { studentId }),
    loadStudentScopes(supabase, { workspaceId, studentId }),
    loadWorkspaceScopes(supabase, { workspaceId }),
    supabase
      .from('student_book_assignments')
      .select('scope_id, status, book_id, books(title)')
      .eq('workspace_id', workspaceId)
      .eq('student_id', studentId)
      .in('status', ['active', 'pending']),
    supabase
      .from('weekly_flows')
      .select('id, due_at')
      .eq('student_id', studentId)
      .eq('status', 'active')
      .maybeSingle(),
  ])

  // Müfredattan ya da kitaptan gelen ama havuzda olmayan alan havuza
  // yazılır (148'in backfill'inden sonra atanan kitaplar). Görev ancak
  // havuzdaki aktif derse eklenebildiği için bu senkron gerekli.
  const inPool = new Set(pool.map((c) => c.scopeId))
  const missing = union.filter((s) => !inPool.has(s.id))
  if (missing.length > 0) {
    await supabase.from('student_courses').upsert(
      missing.map((s) => ({ workspace_id: workspaceId, student_id: studentId, scope_id: s.id, active: true })),
      { onConflict: 'student_id,scope_id', ignoreDuplicates: true }
    )
  }
  const courses: CourseView[] = [
    ...pool,
    ...missing.map((s) => ({ scopeId: s.id, name: s.name, levelExam: s.levelExam, active: true })),
  ]

  const tasks = await loadStudentTasks(supabase, { studentId })

  const resourceCount = new Map<string, { total: number; active: number }>()
  const unassignedBooks: { bookId: string; title: string }[] = []
  type Row = { scope_id: string | null; status: string; book_id: string; books: { title: string } | { title: string }[] | null }
  for (const r of (assignments ?? []) as Row[]) {
    if (!r.scope_id) {
      const b = Array.isArray(r.books) ? r.books[0] : r.books
      unassignedBooks.push({ bookId: r.book_id, title: b?.title ?? 'Adsız kaynak' })
      continue
    }
    const cur = resourceCount.get(r.scope_id) ?? { total: 0, active: 0 }
    resourceCount.set(r.scope_id, { total: cur.total + 1, active: cur.active + (r.status === 'active' ? 1 : 0) })
  }
  unassignedBooks.sort((a, b) => a.title.localeCompare(b.title, 'tr'))

  let planPublished = false
  if (flow) {
    const { count } = await supabase
      .from('homework_batches')
      .select('id', { count: 'exact', head: true })
      .eq('weekly_flow_id', flow.id as string)
      .eq('status', 'active')
    planPublished =
      (count ?? 0) > 0 ||
      tasks.some((t) => t.weeklyFlowId === flow.id && t.createdByRole === 'teacher' && t.status !== 'draft')
  }

  return {
    courses,
    tasks,
    resourceCount,
    unassignedBooks,
    workspaceScopes,
    activeFlow: flow ? { id: flow.id as string, dueAt: flow.due_at as string } : null,
    planPublished,
  }
}
