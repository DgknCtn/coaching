import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { alanKur } from './kur'

// SON İŞLEMİ GERİ AL (206), veritabanı düzeyinde: her işlem yapılır, geri
// alınır ve ilgili BÜTÜN satırlar baştaki haliyle karşılaştırılır.
test.describe.configure({ mode: 'serial' })

let alan: Awaited<ReturnType<typeof alanKur>>
const env = () => alan
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
const auth = { persistSession: false, autoRefreshToken: false }
const service = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth })

const TABLES = ['student_book_assignments', 'student_book_targets', 'homework_plans', 'homework_batches', 'homework_items', 'test_completions'] as const
type Row = Record<string, unknown>

let token: string
let assignmentId: string
let items: { id: string; book_test_id: string; homework_batch_id: string }[]

async function rows(table: string): Promise<Row[]> {
  const { data, error } = await service.from(table).select('*').eq('workspace_id', env().workspaceId).order('id')
  if (error) throw new Error(`${table}: ${error.message}`)
  return (data as Row[]).map(({ updated_at: _, ...r }) => r)
}
const snapshot = async () => Object.fromEntries(await Promise.all(TABLES.map(async t => [t, await rows(t)] as const)))
const as = (jwt: string, undoId?: string): SupabaseClient =>
  createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth,
    global: { headers: { Authorization: `Bearer ${jwt}`, ...(undoId ? { 'x-undo-id': undoId } : {}) } },
  })
async function ok<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(error.message)
  return data
}
const setItems = (values: Row, ids = items.map(i => i.id)) => ok(service.from('homework_items').update(values).in('id', ids))

/** İşlem gerçekten bir şey değiştirir; geri alınca hiçbir satır farklı kalmaz. */
async function undoes(what: string, act: (db: SupabaseClient) => Promise<unknown>) {
  const before = await snapshot()
  const id = randomUUID()
  await act(as(token, id))
  expect(await snapshot(), `${what}: işlem etkisiz`).not.toEqual(before)
  expect(await ok(as(token).rpc('undo_ready', { p_undo_id: id }))).toBe(true)
  await ok(as(token).rpc('undo_action', { p_undo_id: id }))
  expect(await snapshot(), `${what}: geri alınınca fark kaldı`).toEqual(before)
}

test.beforeAll(async () => {
  alan = await alanKur()
  const db = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth })
  const { data } = await db.auth.signInWithPassword({ email: env().email, password: env().password })
  token = data.session!.access_token
  items = (await rows('homework_items')) as typeof items
  assignmentId = (await rows('student_book_assignments'))[0].id as string
  expect(items).toHaveLength(4)
})

test('ödevden çıkar, tamamlandı işle, önceden yapılmış', async () => {
  const ids = items.map(i => i.id)
  const units = { p_student_book_assignment_id: assignmentId, p_book_test_ids: items.slice(0, 2).map(i => i.book_test_id) }
  await undoes('iki testi çıkar', db => ok(db.rpc('release_homework_items', { p_item_ids: ids.slice(0, 2), p_reason: null })))
  await undoes('hepsini çıkar (ödev arşive iner)', db => ok(db.rpc('release_homework_items', { p_item_ids: ids, p_reason: 'deneme' })))
  await undoes('ödevi aktif yükten çıkar', db => ok(db.rpc('release_batch_from_active_load', { p_batch_ids: [items[0].homework_batch_id] })))
  await undoes('panelden tamamlandı', db => ok(db.rpc('complete_homework_items_manually', { p_item_ids: ids.slice(0, 3) })))
  await undoes('haritadan tamamlandı', db => ok(db.rpc('complete_units_manually', { ...units, p_studied_on: null })))
  await undoes('önceden yapılmış', db => ok(db.rpc('mark_units_done_before', units)))

  await ok(as(token).rpc('complete_units_manually', { ...units, p_studied_on: null }))
  await undoes('tamamlanmayı geri al', db => ok(db.rpc('revert_units_completion', units)))
  await ok(as(token).rpc('revert_units_completion', units))
  await ok(service.from('test_completions').delete().eq('workspace_id', env().workspaceId))
  await setItems({ status: 'pending', completed_at: null, completed_by_profile_id: null, released_at: null, release_reason: null })
})

test('onayla, geri gönder, gelecek haftaya devret; bildirim bırakmaz', async () => {
  await setItems({ status: 'pending_approval', submitted_at: new Date().toISOString() })
  const queued = async () => (await ok(service.from('notification_outbox').select('id').is('sent_at', null)))!.length
  const ids = items.map(i => i.id)
  const n = await queued()
  await undoes('günü düzeltip onayla', async db => {
    await ok(db.rpc('set_homework_items_studied_on', { p_item_ids: ids, p_date: new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' }) }))
    await ok(db.rpc('approve_selected_homework_items', { p_homework_item_ids: ids }))
  })
  expect(await queued()).toBe(n)
  await undoes('geri gönder ve devret', async db => {
    await Promise.all(ids.map(id => ok(db.rpc('reject_homework_item', { p_homework_item_id: id, p_note: null }))))
    await ok(db.rpc('carry_homework_items', { p_item_ids: ids, p_target: 'next' }))
  })
  expect(await queued()).toBe(n)
  await setItems({ status: 'pending', submitted_at: null })
})

test('bu haftaya devret; kitabı kaldır, sil ve ata', async () => {
  const batch = { id: items[0].homework_batch_id }
  const { weekly_flow_id } = (await rows('homework_batches')).find(b => b.id === batch.id)!
  await ok(service.from('homework_batches').update({ weekly_flow_id: null }).match(batch))
  await undoes('bu haftaya devret', db => ok(db.rpc('carry_homework_items', { p_item_ids: items.slice(0, 3).map(i => i.id), p_target: 'current' })))
  await ok(service.from('homework_batches').update({ weekly_flow_id }).match(batch))
  await undoes('kitabı arşivle', db => ok(db.rpc('archive_assignment', { p_assignment_id: assignmentId })))

  const { workspaceId, studentId } = env()
  const term = (await rows('academic_terms'))[0].id
  await ok(as(token).rpc('create_book_with_sections_and_tests', { p_workspace_id: workspaceId, p_title: 'İkinci Kitap', p_subject: 'Fizik', p_academic_term_id: term, p_publisher: null, p_level_exam: 'TYT', p_edition_year: null, p_description: null, p_sections: [{ title: 'Kuvvet', test_count: 3 }], p_tracking_mode: 'test', p_video_mode: 'none', p_video_url: null }))
  const book = (await rows('books')).find(b => b.title === 'İkinci Kitap')!.id
  const assign = async (db: SupabaseClient) => {
    const r = (await ok(db.rpc('assign_book_to_student', { p_workspace_id: workspaceId, p_student_id: studentId, p_book_id: book, p_academic_term_id: term, p_start_date: null, p_target_end_date: null, p_scope_id: null }))) as { student_book_assignment_id: string }
    await ok(db.rpc('set_student_book_plan', { p_assignment_id: r.student_book_assignment_id, p_status: 'active', p_role: null, p_clear_role: false }))
    return r.student_book_assignment_id
  }
  await undoes('kitap ata', assign)
  const second = await assign(as(token))
  await undoes('kullanılmamış kitabı sil', db => ok(db.rpc('delete_unused_assignment', { p_assignment_id: second })))
  await ok(as(token).rpc('delete_unused_assignment', { p_assignment_id: second }))
})

test('araya başka işlem girdiyse, ikinci kez ya da başkası için geri alınmaz', async () => {
  const id = randomUUID()
  const target = [items[0].id]
  await ok(as(token, id).rpc('release_homework_items', { p_item_ids: target, p_reason: null }))
  // İşlemin değiştirdiği sütun sonradan yine değişti.
  const { released_at } = (await rows('homework_items')).find(r => r.id === target[0])!
  await setItems({ released_at: '2026-01-01T00:00:00+00:00' }, target)
  const changed = await snapshot()
  expect((await as(token).rpc('undo_action', { p_undo_id: id })).error?.message).toContain('o arada değişti')
  expect(await snapshot()).toEqual(changed)

  await setItems({ released_at }, target)
  const other = await service.auth.admin.createUser({ email: `baska-${randomUUID().slice(0, 8)}@example.com`, password: 'Deneme-123456', email_confirm: true })
  const login = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth })
  const stranger = (await login.auth.signInWithPassword({ email: other.data.user!.email!, password: 'Deneme-123456' })).data.session!.access_token
  await ok(login.rpc('create_teacher_workspace', { p_auth_user_id: other.data.user!.id, p_full_name: 'Başka Koç', p_email: other.data.user!.email, p_workspace_name: 'Başka Alan' }))
  expect(await ok(as(stranger).rpc('undo_ready', { p_undo_id: id }))).toBe(false)
  expect((await as(stranger).rpc('undo_action', { p_undo_id: id })).error?.message).toContain('artık geri alınamaz')
  expect((await as(token).from('undo_journal').select('seq')).error).not.toBeNull()

  await ok(as(token).rpc('undo_action', { p_undo_id: id }))
  expect((await as(token).rpc('undo_action', { p_undo_id: id })).error?.message).toContain('artık geri alınamaz')
  // Başlıksız işlem günlüğe hiç yazılmaz.
  const { count } = await service.from('undo_journal').select('*', { count: 'exact', head: true }).eq('undo_id', id)
  expect(count ?? 0).toBe(0)
})
