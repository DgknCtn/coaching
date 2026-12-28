import { expect, test, type Locator, type Page } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { login } from '../e2e/helpers/live'
import { alanKur } from './kur'

// Revize 4.1 · Ödev verme ve kontrol, koçun ekranından.
test.describe.configure({ mode: 'serial', timeout: 25_000 })

const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/ekranlar/${name}.png` })
const box = async (l: Locator) => (await l.boundingBox())!

let alan: Awaited<ReturnType<typeof alanKur>>
let coach: Page
let bookId: string
let given: string[]
let numbers: { given: number[]; fresh: number[] }

type Item = { id: string; status: string; book_test_id: string; homework_batch_id: string; carried_to_item_id: string | null; book_id: string }
const items = async () => (await service.from('homework_items').select('*').eq('workspace_id', alan.workspaceId)).data as Item[]
const planner = async (page: Page) => {
  await page.goto(`/teacher/students/${alan.studentId}/homework/new?book=${bookId}`)
  await page.waitForLoadState('networkidle')
}

test.beforeAll(async ({ browser }) => {
  alan = await alanKur()
  const first = await items()
  bookId = first[0].book_id
  // İki test geçen haftadan yapılmadan kaldı; ikisi hiç verilmedi.
  await service.from('homework_items').delete().in('id', first.slice(2).map(i => i.id))
  // Harita kaydırılacak kadar uzun olsun.
  const { data: long, error } = await service.from('book_sections').insert({ workspace_id: alan.workspaceId, book_id: bookId, title: 'Köklü Sayılar', order_index: 2 }).select('id').single()
  if (error) throw error
  const more = await service.from('book_tests').insert(Array.from({ length: 300 }, (_, i) => ({ workspace_id: alan.workspaceId, book_id: bookId, section_id: long.id, title: `Test ${i + 7}`, order_index: i + 7 })))
  if (more.error) throw more.error
  given = first.slice(0, 2).map(i => i.book_test_id)
  const past = new Date(Date.now() - 2 * 86_400_000)
  const due = { due_at: past.toISOString() }
  await service.from('homework_batches').update({ ...due, due_date: due.due_at.slice(0, 10) }).eq('workspace_id', alan.workspaceId)
  await service.from('homework_plans').update(due).eq('workspace_id', alan.workspaceId)
  await service.from('weekly_flows').update(due).eq('student_id', alan.studentId)
  const tests = (await service.from('book_tests').select('id, order_index').eq('workspace_id', alan.workspaceId).order('order_index')).data!
  const no = (keep: (id: string) => boolean) => tests.filter(t => keep(t.id)).map(t => t.order_index as number)
  numbers = { given: no(id => given.includes(id)), fresh: no(id => !given.includes(id)).slice(0, 2) }

  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] })
  coach = await context.newPage()
  await login(coach, alan.email, alan.password)
  await expect(coach).toHaveURL(/\/teacher/)
})

test('kitap satırı ve seçim çubuğu kaydırınca birlikte sabit kalır', async () => {
  for (const [width, height, top] of [[1280, 420, 0], [390, 640, 56]] as const) {
    await coach.setViewportSize({ width, height })
    await planner(coach)
    await coach.evaluate(() => window.scrollTo(0, 600))
    await coach.waitForTimeout(200)
    const row = await box(coach.getByRole('region', { name: 'Kitap ve ilerleme' }))
    const bar = await box(coach.locator('[data-sticky-map]'))
    await shot(coach, `r41-sabit-${width}`)
    expect(await coach.evaluate(() => window.scrollY), 'sayfa kaymalı').toBeGreaterThan(500)
    expect(Math.abs(row.y - top)).toBeLessThanOrEqual(1)
    expect(bar.y).toBeGreaterThanOrEqual(row.y + row.height)
    expect(bar.y - (row.y + row.height)).toBeLessThanOrEqual(10)
    expect(await coach.evaluate(() => document.documentElement.scrollWidth), 'yana taşma olmamalı').toBeLessThanOrEqual(width)
  }
})

test('"onay bekliyor"a dokununca "Onayla" aynı yerde belirmez', async () => {
  const [one] = await items()
  await service.from('homework_items').update({ status: 'pending_approval', submitted_at: new Date().toISOString() }).eq('id', one.id)
  for (const width of [1280, 1024, 768, 390]) {
    await coach.setViewportSize({ width, height: 900 })
    await planner(coach)
    const pill = coach.getByRole('button', { name: '1 onay bekliyor' })
    const p = await box(pill)
    await pill.click()
    const approve = coach.getByRole('button', { name: /^Onayla/ })
    await expect(approve).toBeVisible()
    const a = await box(approve)
    await shot(coach, `r41-onay-${width}`)
    const apart = a.x + a.width <= p.x || p.x + p.width <= a.x || a.y + a.height <= p.y || p.y + p.height <= a.y
    expect(apart, `${width}px: düğme uyarının üstüne geldi`).toBe(true)
  }
  await service.from('homework_items').update({ status: 'pending', submitted_at: null }).eq('id', one.id)
})

test('2 yeni + 2 geçen haftadan: tek düğme, tek kayıt; eski hafta sonucunu korur', async () => {
  await coach.setViewportSize({ width: 1280, height: 900 })
  await planner(coach)
  const pick = async () => {
    await coach.getByLabel('Haritadan test seç').fill([...numbers.given, ...numbers.fresh].sort((a, b) => a - b).join(', '))
    await coach.getByRole('button', { name: 'Bu haftanın ödevine ekle (4)' }).click()
  }
  await pick()
  await expect(coach.getByText('4 test ödeve eklendi')).toBeVisible()
  await coach.waitForTimeout(500)
  await shot(coach, 'r41-geri-al')
  await coach.getByRole('button', { name: 'Geri al', exact: true }).click()
  await expect(coach.getByText('Kitap çalışmaları: 0')).toBeVisible()

  await pick()
  await expect(coach.getByText('Kitap çalışmaları: 4')).toBeVisible()
  const day = coach.locator('aside input[type="date"]')
  if (await day.count()) await day.first().fill(new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10))
  await coach.getByRole('button', { name: 'Planı yayımla' }).click()
  // Kapanmamış hafta varsa önce o sorulur.
  const confirm = coach.getByRole('button', { name: /^Haftayı .*yayınla$/ })
  const done = coach.getByText(/yayımlandı\./)
  await expect(confirm.or(done).first()).toBeVisible()
  if (await confirm.isVisible()) await confirm.click()
  await expect(done).toBeVisible()

  const all = await items()
  const open = all.filter(i => i.status === 'pending')
  expect(open).toHaveLength(4)
  expect(new Set(open.map(i => i.book_test_id)).size).toBe(4)
  expect(new Set(open.map(i => i.homework_batch_id)).size).toBe(1)
  expect(all.filter(i => i.status === 'cancelled' && i.carried_to_item_id).map(i => i.book_test_id).sort()).toEqual([...given].sort())
})

test('ödev kontrolü kitap kitap; işlem geri alınır; cümle kopyalanır', async () => {
  // Aynı ödeve başka dersten ikinci kitap.
  const open = (await items()).filter(i => i.status === 'pending')
  const batch = open[0].homework_batch_id
  const { data: sba } = await service.from('student_book_assignments').select('*').eq('student_id', alan.studentId).single()
  const { data: fizik } = await service.from('books').insert({ workspace_id: alan.workspaceId, academic_term_id: sba.academic_term_id, title: 'Deneme Fizik Kitabı', subject: 'Fizik', tracking_mode: 'test' }).select('id').single()
  const { data: section, error } = await service.from('book_sections').insert({ workspace_id: alan.workspaceId, book_id: fizik!.id, title: 'Kuvvet', order_index: 1 }).select('id').single()
  if (error) throw error
  const { data: units, error: e2 } = await service.from('book_tests').insert([1, 2].map(n => ({ workspace_id: alan.workspaceId, book_id: fizik!.id, section_id: section!.id, title: `Test ${n}`, order_index: n }))).select('id')
  if (e2) throw e2
  const { data: sba2, error: e3 } = await service.from('student_book_assignments').insert({ workspace_id: alan.workspaceId, academic_term_id: sba.academic_term_id, student_id: alan.studentId, book_id: fizik!.id, assigned_by_profile_id: sba.assigned_by_profile_id, status: 'active' }).select('id').single()
  if (e3) throw e3
  const { error: e4 } = await service.from('homework_items').insert(units!.map(u => ({ workspace_id: alan.workspaceId, homework_batch_id: batch, student_book_assignment_id: sba2!.id, book_id: fizik!.id, section_id: section!.id, book_test_id: u.id })))
  if (e4) throw e4

  await coach.goto(`/teacher/students/${alan.studentId}?sekme=odevler`)
  await coach.waitForLoadState('networkidle')
  await expect(coach.getByText('Veli telefonu eksik')).toHaveCount(0)
  await coach.getByRole('button', { name: /Aktif yükten çıkarılanlar/ }).click()
  await expect(coach.getByText(/2 zamanında yapılmadı/)).toBeVisible()

  await coach.getByRole('button', { name: 'Kopyala' }).first().click()
  await expect(coach.getByText('Kopyalandı')).toBeVisible()
  const copied = await coach.evaluate(() => navigator.clipboard.readText())
  await expect(coach.getByText(copied, { exact: true }), 'cümle ekrandakiyle aynı olmalı').toBeVisible()

  await coach.getByRole('button', { name: 'İşlemler' }).first().click()
  const drawer = coach.getByRole('dialog')
  await expect(drawer.getByRole('heading', { level: 3 })).toHaveCount(2)
  await expect(drawer.getByRole('button', { expanded: true })).toHaveCount(1)
  await shot(coach, 'r41-kontrol')
  await drawer.getByRole('button', { name: '6 çalışmayı aktif yükten çıkar' }).click()
  await expect.poll(async () => (await items()).filter(i => i.status === 'pending').length).toBe(0)
  await coach.getByRole('button', { name: 'Geri al', exact: true }).click()
  await expect(coach.getByText('Son işlem geri alındı.')).toBeVisible()
  expect((await items()).filter(i => i.status === 'pending')).toHaveLength(6)
})

test('kitap ata ve kaldır geri alınır; soru penceresi açıkken de', async () => {
  const assigned = async () => (await service.from('student_book_assignments').select('book_id, status').eq('student_id', alan.studentId)).data!
  const { data: plan } = await service.from('student_book_assignments').select('academic_term_id').eq('student_id', alan.studentId).limit(1).single()
  const { data: book, error } = await service.from('books').insert({ workspace_id: alan.workspaceId, academic_term_id: plan!.academic_term_id, title: 'Yeni Matematik Kitabı', subject: 'Matematik', tracking_mode: 'test' }).select('id').single()
  if (error) throw error
  const { data: section } = await service.from('book_sections').insert({ workspace_id: alan.workspaceId, book_id: book.id, title: 'Kümeler', order_index: 1 }).select('id').single()
  await service.from('book_tests').insert({ workspace_id: alan.workspaceId, book_id: book.id, section_id: section!.id, title: 'Test 1', order_index: 1 })

  const before = await assigned()
  await planner(coach)
  await coach.getByRole('button', { name: 'Kitap ekle' }).click()
  await coach.getByRole('button', { name: /^Yeni Matematik Kitabı/ }).click()
  await coach.getByRole('button', { name: 'Ata ve aç' }).click()
  await expect(coach.getByRole('dialog', { name: 'Bu kitapta daha önce yapılan var mı?' })).toBeVisible()
  await coach.waitForTimeout(500)
  await shot(coach, 'r41-ata')
  await coach.getByRole('button', { name: 'Geri al', exact: true, includeHidden: true }).click()
  await expect(coach.getByText('Son işlem geri alındı.')).toBeVisible()
  expect(await assigned()).toHaveLength(before.length)
  await expect(coach.getByRole('dialog')).toHaveCount(0)

  await coach.goto(`/teacher/students/${alan.studentId}/books/${bookId}`)
  await coach.waitForLoadState('networkidle')
  const open = (await items()).filter(i => i.status === 'pending').length
  await coach.getByRole('button', { name: /arşivle|kaldır/i }).first().click()
  await coach.getByRole('button', { name: 'Arşivle', exact: true }).click()
  await expect(coach.getByText('Kaynak arşivlendi.')).toBeVisible()
  expect((await assigned()).find(a => a.book_id === bookId)!.status).toBe('archived')
  await coach.getByRole('button', { name: 'Geri al', exact: true }).click()
  await expect(coach.getByText('Son işlem geri alındı.')).toBeVisible()
  expect((await assigned()).find(a => a.book_id === bookId)!.status).toBe('active')
  expect((await items()).filter(i => i.status === 'pending')).toHaveLength(open)
})
