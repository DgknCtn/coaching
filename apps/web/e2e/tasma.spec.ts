import { test, expect } from '@playwright/test'
import { horizontalOverflow } from './helpers/overflow'

// YANA TAŞMA — TELEFONDA, HERKESE AÇIK SAYFALAR (docs/web-ux-plan.md, H1–H3).
//
// Hesap istemez, CI'da da koşar. Panel sayfalarını canlı hesapla
// mobil-yuruyus.spec.ts gezer; ölçü ikisinde de aynıdır.
const ROUTES = [
  '/',
  '/demo',
  '/ozellikler',
  '/lgs-kocluk-takip',
  '/yks-kocluk-programi',
  '/ozel-ders-ogrenci-takip',
  '/login',
  '/register',
  '/forgot-password',
  '/blog',
  '/destek-mobil',
  '/hesap-silme',
  '/gizlilik',
  '/kosullar',
  '/mesafeli-satis',
  '/on-bilgilendirme',
  '/iade',
]

for (const width of [360, 390]) {
  test.describe(`${width} px`, () => {
    // Giriş animasyonları kapalı: kayarak gelen bölüm geçici taşma üretir.
    test.use({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true, contextOptions: { reducedMotion: 'reduce' } })

    for (const route of ROUTES) {
      test(`${route} yana taşmıyor`, async ({ page }) => {
        await page.goto(route)
        expect(new URL(page.url()).pathname).toBe(route)
        expect(await horizontalOverflow(page, width)).toBeLessThanOrEqual(0)
      })
    }
  })
}
