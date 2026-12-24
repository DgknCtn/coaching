import { expect, test, type Browser, type Page } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { issueParentPin, issueStudentPin, login } from '../e2e/helpers/live'

// Sıralı: her akış bir öncekinin bıraktığı veriyle sürer.
test.describe.configure({ mode: 'serial' })

const env = () => JSON.parse(process.env.YEREL!) as { email: string; password: string; studentId: string; workspaceId: string }
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/ekranlar/${name}.png`, fullPage: true })
const open = async (browser: Browser, width = 1280) => (await browser.newContext({ viewport: { width, height: 900 } })).newPage()
const service = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })

let coach: Page
let student: { username: string; pin: string }

test.beforeAll(async ({ browser }) => {
  coach = await open(browser)
  await login(coach, env().email, env().password)
  await expect(coach).toHaveURL(/\/teacher/)
})

test('koç sayfasını yayınlar; ziyaretçi ön görüşme ister; koç görür ve kapatır', async ({ browser }) => {
  await coach.goto('/teacher/tanitim')
  await coach.waitForLoadState('networkidle')
  await coach.getByLabel('Kendinizi anlatın').fill('Haftalık planla çalışırım ve her hafta sonunda birlikte değerlendiririz.')
  await coach.getByLabel('Çalışma alanları').fill('TYT, AYT')
  await coach.getByRole('button', { name: 'Taslak olarak kaydet' }).click()
  await expect(coach.getByLabel('Sayfa adresi')).toHaveValue('deneme-koc')

  const visitor = await open(browser, 390)
  expect((await visitor.goto('/koc/deneme-koc'))!.status(), 'taslak görünmemeli').toBe(404)

  await coach.getByRole('button', { name: 'Yayınla', exact: true }).click()
  await expect(coach.getByText('Yayında', { exact: true })).toBeVisible()

  await visitor.goto('/koc/deneme-koc')
  await visitor.waitForLoadState('networkidle')
  await shot(visitor, 'koc-sayfasi-390')
  for (let i = 0; i < 2; i++) {
    await visitor.goto('/koc/deneme-koc')
    await visitor.waitForLoadState('networkidle')
    await visitor.getByLabel('Adınız soyadınız').fill('Uydurma Veli')
    await visitor.getByLabel('Telefonunuz').fill('0500 000 00 00')
    await visitor.getByRole('checkbox').check()
    await visitor.getByRole('button', { name: 'Ön görüşme iste' }).click()
    await expect(visitor.getByText('İsteğiniz iletildi.')).toBeVisible()
  }

  await coach.goto('/teacher')
  await expect(coach.getByRole('link', { name: /1 yeni ön görüşme isteği/ })).toBeVisible()
  await coach.goto('/teacher/tanitim')
  await coach.waitForLoadState('networkidle')
  await expect(coach.getByText('Uydurma Veli')).toHaveCount(1)
  await shot(coach, 'koc-istekler-1280')
  await coach.getByRole('button', { name: 'Görüştüm' }).click()
  await expect(coach.getByRole('button', { name: 'Görüştüm' })).toHaveCount(0)

  await coach.getByRole('button', { name: 'Yayından kaldır' }).click()
  await expect(coach.getByText('Yayında', { exact: true })).toHaveCount(0)
  expect((await visitor.goto('/koc/deneme-koc'))!.status()).toBe(404)

  const { data } = await service().from('notification_outbox').select('title, body').eq('event', 'lead_received')
  expect(data, 'tek istek, tek bildirim').toHaveLength(1)
  expect(JSON.stringify(data)).not.toMatch(/Uydurma|0500/)
})

// Sayacı başlatır, başlangıcı geriye alır (beklememek için), sayfayı yeniler.
async function runTimer(page: Page, minutes: number) {
  await page.getByRole('button', { name: /^Süre tut: / }).first().click()
  await expect(page.getByRole('timer')).toBeVisible()
  await page.evaluate(m => {
    const key = Object.keys(localStorage).find(k => k.startsWith('iz-odak:'))!
    const v = JSON.parse(localStorage.getItem(key)!)
    v.startedAt -= m * 60_000
    localStorage.setItem(key, JSON.stringify(v))
  }, minutes)
  await page.reload()
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('timer')).toHaveText(new RegExp(`^${String(minutes).padStart(2, '0')}:`))
}

test('öğrenci ödevine süre tutar; koç dakikayı ve işi görür', async ({ browser }) => {
  student = await issueStudentPin(coach, env().studentId)
  const page = await open(browser, 390)
  await login(page, student.username, student.pin)
  await expect(page).toHaveURL(/\/student/)
  await page.goto('/student/haftam')
  await page.waitForLoadState('networkidle')
  await expect(page.getByText('Haftaya bağlı olmayan ödevler'), 'yayımlanan ödev haftaya bağlanmalı').toHaveCount(0)
  await shot(page, 'haftam-390')

  await runTimer(page, 5)
  await page.getByRole('button', { name: 'Durdur' }).click()
  await page.getByRole('button', { name: 'Geri al' }).click()
  await expect.poll(async () => (await service().from('student_focus_sessions').select('id')).data?.length, 'geri alınan süre silinmeli').toBe(0)

  await runTimer(page, 12)
  await shot(page, 'sayac-390')
  await page.getByRole('button', { name: 'Durdur' }).click()
  await expect(page.getByText(/12 dk kaydedildi/)).toBeVisible()
  await expect(page.getByRole('timer')).toHaveCount(0)

  await coach.goto(`/teacher/students/${env().studentId}`)
  await coach.waitForLoadState('networkidle')
  await expect(coach.getByText('Çalışma süresi').first()).toBeVisible()
  await expect(coach.getByText('12 dk').first()).toBeVisible()
  await shot(coach, 'koc-calisma-suresi-1280')

  const { data } = await service().from('student_focus_sessions').select('minutes, work_title')
  expect(data).toEqual([{ minutes: 12, work_title: 'Deneme Matematik Kitabı' }])
})

test('öğrenci işi bitirir; koç onaylar', async ({ browser }) => {
  const page = await open(browser, 390)
  await login(page, student.username, student.pin)
  await page.goto('/student/haftam')
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: /bitirdim/i, disabled: false }).first().click()
  await expect.poll(async () => (await service().from('homework_items').select('id').not('submitted_at', 'is', null)).data?.length ?? 0).toBeGreaterThan(0)
  await coach.goto('/teacher')
  await expect(coach.getByRole('heading', { name: /çalışma onayınızı bekliyor/ })).toBeVisible()
  await shot(coach, 'koc-bugun-1280')

  await coach.waitForLoadState('networkidle')
  await coach.getByRole('button', { name: /^Onayla: / }).first().click()
  await expect.poll(async () => (await service().from('homework_items').select('id').eq('status', 'completed')).data?.length ?? 0, 'koçun onayı kaydedilmeli').toBeGreaterThan(0)
})

test('veli girer; çalışma süresini okuyamaz, açılan numarayı görür', async ({ browser }) => {
  await coach.goto('/teacher/ayarlar')
  await coach.waitForLoadState('networkidle')
  await coach.getByLabel('WhatsApp numaranız').fill('0500 000 00 01')
  await coach.getByLabel('WhatsApp numaranız').press('Enter')
  await expect(coach.getByText('Numaranız velilere açıldı.')).toBeVisible()

  const parent = await issueParentPin(coach, env().studentId)
  const page = await open(browser, 390)
  await login(page, parent.username, parent.pin)
  await expect(page).toHaveURL(/\/parent/)
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('link', { name: /WhatsApp/ }).first()).toBeVisible()
  await expect(page.getByText('12 dk')).toHaveCount(0)
  await shot(page, 'veli-390')
})
