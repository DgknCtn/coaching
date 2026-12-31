import { expect, test, type Page } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { login } from '../e2e/helpers/live'
import { schoolYearOf, slotKey, STANDARD_SLOTS } from '../../../packages/shared/src/exam-slots'
import { alanKur } from './kur'

// Revize 5.0 · Gelecek sınava hazırlık, koçun ekranından. Dağılımlar
// uydurmadır; plandaki 7 + 2 = 9 soruluk örnek kurulur.
test.describe.configure({ mode: 'serial', timeout: 30_000 })

const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/ekranlar/5-0-${name}.png`, fullPage: true })
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)
const EXAM = day(13)
const YEAR = schoolYearOf(day(0))

async function ins<T = { id: string }>(table: string, rows: object | object[]): Promise<T[]> {
  const { data, error } = await service.from(table).insert(rows).select('*')
  if (error) throw new Error(`${table}: ${error.message}`)
  return data as T[]
}

let alan: Awaited<ReturnType<typeof alanKur>>
let coach: Page
let base: string
let scopeId: string
let pekistirmeId: string
let units: { orijinal: string[]; parkur: string[]; tyt: string[] }
let sba: Record<string, string>
const panel = () => coach.getByRole('region', { name: 'Seçili yazılı' })
const list = () => coach.getByRole('navigation', { name: 'Yazılılar' })
const open = async (path = base) => {
  await coach.goto(path)
  await coach.waitForLoadState('networkidle')
}
const pickScenario = async (label: string) => {
  await panel().getByRole('button', { name: /Değiştir|Senaryo seç/ }).click()
  const dialog = coach.getByRole('dialog')
  await dialog.getByRole('group', { name: 'Dağılım' }).getByRole('button', { name: label, exact: true }).click()
  return dialog
}

test.beforeAll(async ({ browser }) => {
  alan = await alanKur()
  const w = { workspace_id: alan.workspaceId }
  // Resmî müfredat: 11. sınıf (yerelde bir kez kurulur).
  const found11 = (await service.from('curriculum_courses').select('id').eq('grade', 11).eq('subject', 'Matematik').maybeSingle()).data
  const course = found11 ?? (await ins('curriculum_courses', { level_exam: '11. Sınıf', subject: 'Matematik', code_prefix: 'MAT', grade: 11, name: '11. Sınıf Matematik' }))[0]
  if (!found11) {
    const themes = await ins<{ id: string; ord: number }>('curriculum_themes', [
      { course_id: course.id, ord: 1, name: 'İstatistiksel Araştırma Süreci', hours: 24 },
      { course_id: course.id, ord: 2, name: 'Geometrik Şekiller', hours: 62 },
      { course_id: course.id, ord: 3, name: 'Nicelikler ve Değişimler', hours: 36 },
    ])
    const T = (n: number) => themes.find(t => t.ord === n)!.id
    await ins('curriculum_outcomes', [
      { theme_id: T(1), code: 'MAT.11.1.1', ord: 1, text: 'İki değişkenli veriyle çalışabilme' },
      { theme_id: T(2), code: 'MAT.11.2.1', ord: 1, text: 'Dörtgenlerin özelliklerini çözümleyebilme' },
      { theme_id: T(2), code: 'MAT.11.2.2', ord: 2, text: 'Çokgen problemlerini çözebilme' },
      { theme_id: T(3), code: 'MAT.11.3.1', ord: 1, text: 'Trigonometrik fonksiyonları inceleyebilme' },
    ])
  }
  const themes = (await service.from('curriculum_themes').select('id, ord').eq('course_id', course.id)).data as { id: string; ord: number }[]
  const T = (n: number) => themes.find(t => t.ord === n)!.id
  const outcomes = (await service.from('curriculum_outcomes').select('id, code').like('code', 'MAT.11.%')).data as { id: string; code: string }[]
  const O = (c: string) => outcomes.find(o => o.code === c)!.id

  // Yedi senaryo: dörtgenler hepsinde, istatistik altısında.
  await service.from('exam_distributions').delete().is('workspace_id', null).eq('grade', 11)
  for (let n = 1; n <= 7; n++) {
    const [d] = await ins('exam_distributions', {
      name: `Senaryo ${n}`, kind: 'meb_senaryo', school_year: YEAR, grade: 11, subject: 'Matematik', term: 1, exam_no: 2, scenario_no: n,
      exam_date: EXAM, source: 'MEB', source_date: '2026-12-28',
    })
    const row = (ord: number, theme: number, code: string, label: string, questions: number) => ({ distribution_id: d.id, ord, theme_id: T(theme), outcome_id: O(code), outcome_code: code, label, questions })
    await ins('exam_distribution_rows', [
      row(1, 2, 'MAT.11.2.1', 'Dışbükey çokgenlerin özellikleri', 4),
      row(2, 2, 'MAT.11.2.2', 'Çokgen problemleri', 3),
      ...(n === 7 ? [] : [row(3, 1, 'MAT.11.1.1', 'İki değişkenli veri', 2)]),
    ])
  }

  const [{ data: term }, { data: owner }] = await Promise.all([
    service.from('academic_terms').select('id').eq('workspace_id', alan.workspaceId).limit(1).single(),
    service.from('students').select('primary_teacher_profile_id').eq('id', alan.studentId).single(),
  ])
  const { data: found } = await service.from('academic_scopes').select('id, name').eq('workspace_id', alan.workspaceId)
  scopeId = found?.find(s => s.name === '11. Sınıf Matematik')?.id ?? (await ins('academic_scopes', { ...w, name: '11. Sınıf Matematik', subject: 'Matematik', level_exam: '11. Sınıf' }))[0].id
  const tytScope = found?.find(s => s.name === 'TYT Geometri')?.id ?? (await ins('academic_scopes', { ...w, name: 'TYT Geometri', subject: 'Geometri', level_exam: 'TYT' }))[0].id
  const [topic] = await ins('topics', { ...w, scope_id: scopeId, name: 'Dörtgenler (kendi konum)', sort_order: 1 })
  await ins('topic_curriculum_links', { ...w, topic_id: topic.id, theme_id: T(2), outcome_id: null })

  // Kitaplar: 47 test ve 124 sayfa hedef, 80 sayfa pekiştirme, TYT ek.
  sba = {}
  const kitap = async (title: string, mode: 'test' | 'page', count: number, scope: string, role: string | null, link: 'resmi' | 'konu') => {
    const [b] = await ins('books', { ...w, title, subject: 'Matematik', academic_term_id: term!.id, tracking_mode: mode, level_exam: scope === scopeId ? '11. Sınıf' : 'TYT', created_by_profile_id: owner!.primary_teacher_profile_id })
    const [s] = await ins('book_sections', { ...w, book_id: b.id, title: 'Dörtgenler', order_index: 1 })
    const tests = await ins<{ id: string; order_index: number }>('book_tests', Array.from({ length: count }, (_, i) => ({ ...w, book_id: b.id, section_id: s.id, title: `${i + 1}`, order_index: i + 1, page_start: i + 1, page_end: i + 1 })))
    if (link === 'resmi') await ins('book_section_curriculum', { ...w, book_id: b.id, section_id: s.id, theme_id: T(2), outcome_id: O('MAT.11.2.1') })
    else await ins('book_section_topics', { ...w, section_id: s.id, topic_id: topic.id })
    const [a] = await ins('student_book_assignments', { ...w, student_id: alan.studentId, book_id: b.id, academic_term_id: term!.id, scope_id: scope, role, status: 'active' })
    sba[title] = a.id
    return tests.sort((x, y) => x.order_index - y.order_index).map(t => t.id)
  }
  units = {
    orijinal: await kitap('Örnek Soru Bankası', 'test', 47, scopeId, 'ana_calisma', 'resmi'),
    parkur: await kitap('Örnek Parkur', 'page', 124, scopeId, 'temel_olusturma', 'resmi'),
    tyt: await kitap('Örnek TYT Geometri', 'page', 90, tytScope, 'ana_calisma', 'konu'),
  }
  await kitap('Örnek Pekiştirme', 'page', 80, scopeId, 'pekistirme', 'resmi')
  pekistirmeId = sba['Örnek Pekiştirme']

  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  coach = await context.newPage()
  await login(coach, alan.email, alan.password)
  await expect(coach).toHaveURL(/\/teacher/)
  base = `/teacher/students/${alan.studentId}/sinavlar`
})

test('sınav eklerken senaryo seçilince tarih ve soru sayıları dolar', async () => {
  await open()
  await expect(list()).toContainText('tarih girilmedi')
  await list().getByRole('button', { name: 'Matematik 1. Dönem 2. Yazılı: tarih gir' }).click()
  const dialog = coach.getByRole('dialog')
  // Senaryo belli değilken: kaç senaryoda çıktığı yazar, soru sayısı yok.
  await expect(dialog.getByRole('listitem').first()).toContainText('7 senaryonun 7\'sinde')
  await expect(dialog.getByLabel('Tarih')).toHaveValue(EXAM)
  await dialog.getByRole('group', { name: 'Dağılım' }).getByRole('button', { name: '3', exact: true }).click()
  await expect(dialog).toContainText('9 soru')
  await expect(dialog).toContainText('MEB, 28.12.2026')
  await shot(coach, 'ekle')
  await dialog.getByRole('button', { name: 'Kaydet' }).click()
  await expect(coach.getByText('Sınav eklendi.')).toBeVisible()
  await expect(panel()).toContainText('11. Sınıf Matematik, 1. Dönem 2. Yazılı')
  await expect(panel()).toContainText('Bu sınavda ne çıkacak? 9 soru · Senaryo 3 · MEB, 28.12.2026')
  await expect(panel().getByRole('listitem').first()).toContainText('Geometrik Şekiller')
  await expect(panel().getByRole('listitem').first()).toContainText('7soru')
})

test('hedef kitaplar yüzdeye girer; pekiştirme altta, TYT kitabı artı yazar', async () => {
  // Çözülenler sayfanın kullandığı kayıtlardan gelir.
  const { data: batch } = await service.from('homework_batches').select('id').eq('workspace_id', alan.workspaceId).limit(1).single()
  const { data: term } = await service.from('academic_terms').select('id').eq('workspace_id', alan.workspaceId).limit(1).single()
  const w = { workspace_id: alan.workspaceId }
  const give = async (ids: string[], assignment: string, status: string) => {
    const { data: tests } = await service.from('book_tests').select('id, book_id, section_id').in('id', ids)
    return ins<{ id: string; book_test_id: string }>('homework_items', tests!.map(t => ({ ...w, homework_batch_id: batch!.id, student_book_assignment_id: assignment, book_id: t.book_id, section_id: t.section_id, book_test_id: t.id, status })))
  }
  const complete = (ids: string[], assignment: string, items?: { id: string; book_test_id: string }[]) =>
    ins('test_completions', ids.map(id => ({
      ...w, academic_term_id: term!.id, student_id: alan.studentId, student_book_assignment_id: assignment, book_test_id: id, completed_at: new Date().toISOString(),
      source: items ? 'homework' : 'teacher_manual', source_homework_item_id: items?.find(i => i.book_test_id === id)?.id ?? null,
    })))
  const pages = units.parkur.slice(0, 10)
  const done = await give(pages.slice(0, 4), sba['Örnek Parkur'], 'completed')
  await give(pages.slice(4), sba['Örnek Parkur'], 'cancelled')
  await complete(units.orijinal.slice(0, 31), sba['Örnek Soru Bankası'])
  await complete(pages.slice(0, 4), sba['Örnek Parkur'], done)
  await complete(units.parkur.slice(10, 46), sba['Örnek Parkur'])
  await complete(units.tyt.slice(0, 5), sba['Örnek TYT Geometri'])
  await open()
  const card = panel().getByRole('listitem').filter({ hasText: 'Geometrik Şekiller' }).first()
  await expect(card).toContainText('71 / 171 çalışma')
  await expect(card).toContainText('%42')
  // Geniş ekranda üç sütun yan yana.
  const tops = await Promise.all([list(), panel(), coach.getByRole('complementary', { name: 'Seçilen konu' })].map(async l => (await l.boundingBox())!))
  expect(new Set(tops.map(b => Math.round(b.y))).size).toBe(1)
  await expect(card).toContainText('31 / 47 test %66')
  await expect(card).toContainText('40 / 124 sayfa %32')
  await expect(card).toContainText('Örnek Pekiştirme · pekiştirme0 / 80 sayfa')
  await expect(card).toContainText('Örnek TYT Geometri · TYT kitabından ek çalışma+5 sayfa')
  await panel().getByText('Ayrıntı: alt konular').click()
  await shot(coach, 'hazirlik')

  await service.from('student_book_assignments').update({ role: 'ana_calisma' }).eq('id', pekistirmeId)
  await open()
  await expect(card).toContainText('71 / 251 çalışma')
  await expect(card).toContainText('%28')
  await service.from('student_book_assignments').update({ role: 'pekistirme' }).eq('id', pekistirmeId)
})

test('senaryo bilinmiyor ve yeniden Senaryo 3; yapılan çalışma değişmez', async () => {
  await open()
  let dialog = await pickScenario('Bilinmiyor')
  await dialog.getByRole('button', { name: 'Kaydet' }).click()
  await expect(panel()).toContainText('Bu sınavda ne çıkabilir? senaryo belli değil')
  await expect(panel().getByRole('listitem').first()).toContainText("7 senaryonun 7'sinde")
  await expect(panel()).toContainText("7 senaryonun 6'sında")
  await expect(panel()).toContainText('71 / 171 çalışma')
  await shot(coach, 'bilinmiyor')
  dialog = await pickScenario('3')
  // Elle değişen sayı yalnız bu sınavda değişir.
  await dialog.getByLabel('Çokgen problemleri soru sayısı').fill('4')
  await dialog.getByRole('button', { name: 'Kaydet' }).click()
  await expect(panel()).toContainText('10 soru')
  await expect(panel()).toContainText('71 / 171 çalışma')
  const { data } = await service.from('exam_distribution_rows').select('questions').eq('label', 'Çokgen problemleri')
  expect(new Set(data!.map(r => r.questions))).toEqual(new Set([3]))
})

test('tablosu olmayan yazılıda ders saati yazar', async () => {
  await open()
  await list().getByRole('button', { name: 'Matematik 2. Dönem 1. Yazılı: tarih gir' }).click()
  const dialog = coach.getByRole('dialog')
  await expect(dialog).toContainText('Bu sınavda ne çıkabilir?')
  await dialog.getByLabel('Tarih').fill(day(90))
  await dialog.getByRole('button', { name: 'Kaydet' }).click()
  await expect(list()).toContainText('90 gün')
  await list().getByRole('link', { name: /2\. Dönem 1\. Yazılı/ }).click()
  await expect(panel()).toContainText('Bu sınavda ne çıkabilir?')
  await expect(panel().getByRole('listitem').first()).toContainText('62ders saati')
  await shot(coach, 'mufredata-gore')
})

test('sonuç girilince karne; mazeret yerine geçtiği yazılının altında', async () => {
  const old = (await ins('student_exams', { workspace_id: alan.workspaceId, student_id: alan.studentId, scope_id: scopeId, name: '1. Dönem 1. Yazılı', exam_date: day(-20) }))[0].id
  await open(`${base}?sinav=${old}`)
  await expect(list()).toContainText('sonuç bekliyor')
  await panel().getByRole('button', { name: /Senaryo seç|Değiştir/ }).click()
  const edit = coach.getByRole('dialog')
  await edit.getByRole('button', { name: 'Müfredata göre' }).click()
  const theme = edit.getByRole('checkbox', { name: /Geometrik Şekiller/ })
  if (!(await theme.isChecked())) await theme.check()
  await edit.getByRole('button', { name: 'Kaydet' }).click()
  await expect(coach.getByText('Sınav güncellendi.')).toBeVisible()
  await panel().getByRole('button', { name: 'Sonuç ekle' }).click()
  const result = coach.getByRole('dialog')
  await result.getByLabel('Soru dökümü').fill('1\tDörtgenlerin özelliklerini çözümleyebilme\t60\t44\n2\tİki değişkenli veriyle çalışabilme\t40\t12')
  await result.getByRole('button', { name: 'Dökümü oku' }).click()
  await result.getByRole('button', { name: 'Kaydet' }).click()
  await expect(coach.getByText('Sonuç kaydedildi.')).toBeVisible()
  await expect(panel()).toContainText('Bu sınav nasıl geçti?')
  await expect(panel()).toContainText('Sınavda alınan puan')
  await expect(panel()).toContainText('En çok puan Geometrik Şekiller konusunda gitti: 16 puan.')
  await expect(coach.getByRole('complementary', { name: 'Seçilen konu' })).toContainText('Şimdi ne yapacak?')
  await expect(coach.getByRole('complementary', { name: 'Seçilen konu' })).toContainText("7 senaryonun 7'sinde var")
  await panel().getByText(/Soru dökümü · sınav dosyası/).click()
  await shot(coach, 'karne')

  // Girmediği yazılı ve mazereti: asıl kayıt silinmez.
  const missed = (await ins('student_exams', { workspace_id: alan.workspaceId, student_id: alan.studentId, scope_id: scopeId, name: 'Ara yazılı', exam_date: day(-10) }))[0].id
  await open()
  await list().getByRole('button', { name: '+ Mazeret ya da ek sınav' }).click()
  const add = coach.getByRole('dialog')
  await add.getByLabel('Hangi yazılının yerine').selectOption(missed)
  await add.getByLabel('Tarih').fill(day(5))
  await add.getByRole('button', { name: 'Kaydet' }).click()
  await expect(list()).toContainText(/Ara yazılıgirmedi\s*Mazeret sınavı/)
  await expect(list()).toContainText('5 gün')
})

test('okulun kendi dağılımı eklenir ve sınav eklerken çıkar', async () => {
  await open('/teacher/curriculum/dagilimlar')
  await coach.getByRole('button', { name: 'Dağılım ekle' }).click()
  const dialog = coach.getByRole('dialog')
  await dialog.getByLabel('Ad', { exact: true }).fill('Okul 2. dönem 2. yazılı')
  await dialog.getByLabel('Yazılı').selectOption(slotKey(STANDARD_SLOTS[3]))
  for (const [t, n] of [['Geometrik Şekiller (tema geneli)', '4'], ['Nicelikler ve Değişimler (tema geneli)', '3'], ['Dörtgenler (kendi konum)', '2']]) {
    await dialog.getByLabel('Konu ekle').selectOption({ label: t })
    await dialog.getByLabel(`${t.replace(' (tema geneli)', '')} soru sayısı`).fill(n)
  }
  await dialog.getByRole('button', { name: 'Kaydet' }).click()
  await expect(coach.getByText('Dağılım kaydedildi.')).toBeVisible()
  await expect(coach.getByText('9 soru', { exact: true }).first()).toBeVisible()
  await expect(dialog).toBeHidden()
  await shot(coach, 'dagilimlar')
  await open()
  await list().getByRole('button', { name: 'Matematik 2. Dönem 2. Yazılı: tarih gir' }).click()
  await expect(coach.getByRole('dialog').getByRole('button', { name: 'Okul 2. dönem 2. yazılı' })).toHaveAttribute('aria-pressed', 'true')
  await expect(coach.getByRole('dialog')).toContainText('9 soru')
})

test('dar ekranda sütunlar alt alta, yana taşma yok', async () => {
  await coach.setViewportSize({ width: 390, height: 844 })
  await open()
  expect(await coach.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await shot(coach, 'dar')
  await coach.setViewportSize({ width: 1280, height: 900 })
  await open()
  await shot(coach, '1280')
})
