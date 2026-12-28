import { randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { assignBook } from '../../../packages/shared/src/services/teacher-books'
import { ensureFirstWeek, publishHomework } from '../../../packages/shared/src/services/teacher-homework'

// Uydurma koç, dönem, kitap, öğrenci ve yayınlanmış bir ödev. Veri, koçun
// kendi oturumuyla uygulamanın kullandığı işlevlerden açılır; servis
// anahtarı yalnız koç hesabını onaylı açmak için kullanılır.

function must<R extends { data: unknown; error: { message: string } | null }>(what: string, r: R): NonNullable<R['data']> {
  if (r.error || r.data == null) throw new Error(`${what}: ${r.error?.message ?? 'boş sonuç'}`)
  return r.data
}

/** Kendi koçu, öğrencisi ve ödevi olan yeni bir alan; akışlar birbirinin verisine değmez. */
export async function alanKur() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
  if (!['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) throw new Error('Yalnız yerel Supabase ile çalışır.')
  const options = { auth: { persistSession: false, autoRefreshToken: false } }
  const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, options)

  const email = `koc-${randomUUID().slice(0, 8)}@example.com`
  const password = `Deneme-${randomUUID()}`
  const user = must('koç hesabı', await admin.auth.admin.createUser({ email, password, email_confirm: true })).user!

  const db: SupabaseClient = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, options)
  must('koç girişi', await db.auth.signInWithPassword({ email, password }))
  const ws = must('çalışma alanı', await db.rpc('create_teacher_workspace', { p_auth_user_id: user.id, p_full_name: 'Deneme Koç', p_email: email, p_workspace_name: 'Deneme Alanı' })) as { workspace_id: string; profile_id: string }

  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)
  let term = (await db.from('academic_terms').select('id').eq('workspace_id', ws.workspace_id).limit(1).maybeSingle()).data as { id: string } | null
  term ??= must('dönem', await db.from('academic_terms').insert({ workspace_id: ws.workspace_id, name: 'Deneme Dönemi', start_date: day(-30), end_date: day(200), status: 'active', created_by_profile_id: ws.profile_id }).select('id').single())

  const student = must('öğrenci', await db.from('students').insert({ workspace_id: ws.workspace_id, primary_teacher_profile_id: ws.profile_id, full_name: 'Ada Deneme', grade_level: '11', status: 'active' }).select('id').single())
  must('kitap', await db.rpc('create_book_with_sections_and_tests', { p_workspace_id: ws.workspace_id, p_title: 'Deneme Matematik Kitabı', p_subject: 'Matematik', p_academic_term_id: term!.id, p_publisher: null, p_level_exam: 'TYT', p_edition_year: null, p_description: null, p_sections: [{ title: 'Üslü Sayılar', test_count: 6 }], p_tracking_mode: 'test', p_video_mode: 'none', p_video_url: null }))
  const book = must('kitap kaydı', await db.from('books').select('id').eq('workspace_id', ws.workspace_id).single())
  const assigned = await assignBook(db, { workspaceId: ws.workspace_id }, { studentId: student.id, bookId: book.id, scopeId: null })
  if (assigned.error) throw new Error(`kitap atama: ${assigned.error}`)
  const sba = must('atama kaydı', await db.from('student_book_assignments').select('id').eq('student_id', student.id).single())
  const tests = must('testler', await db.from('book_tests').select('id').eq('workspace_id', ws.workspace_id).limit(4))

  // Koçun ekranının kullandığı yayımlama: ilk haftayı açar, ödevi haftaya bağlar.
  await ensureFirstWeek(db, { studentId: student.id, dueDate: day(5) })
  const published = await publishHomework(db, ws.workspace_id, {
    workspaceId: ws.workspace_id, termId: term!.id, studentId: student.id, dueDate: day(5),
    items: tests.map(t => ({ student_book_assignment_id: sba.id, book_test_id: t.id })),
  })
  if ('error' in published && published.error) throw new Error(`ödev: ${published.error}`)
  if ('attachFailed' in published && (published.attachFailed || published.flowWarning)) throw new Error(`ödev haftaya bağlanmadı: ${published.flowWarning}`)

  return { email, password, studentId: student.id as string, workspaceId: ws.workspace_id }
}

export default async function kur() {
  process.env.YEREL = JSON.stringify(await alanKur())
}
