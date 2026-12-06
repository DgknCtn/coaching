import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { INTENT_PAGES } from '@/lib/marketing/intent-pages'
import { PUBLIC_ROUTES } from '@/lib/brand'
import { isPublicPath } from '@/lib/route-access'

// §6.3 arama niyeti sayfaları: her biri sayfa dosyası, herkese açık yol
// ve site haritasında; arama sonucu metni sınırlar içinde; uydurma
// istatistik yok.
describe('arama niyeti sayfaları', () => {
  it.each(INTENT_PAGES.map(p => [p.slug, p] as const))('%s', (slug, p) => {
    expect(existsSync(join(process.cwd(), 'app', slug, 'page.tsx'))).toBe(true)
    expect(isPublicPath(`/${slug}`)).toBe(true)
    expect(PUBLIC_ROUTES.some(r => r.path === `/${slug}`)).toBe(true)
    expect(p.title.length).toBeLessThanOrEqual(65)
    expect(p.description.length).toBeGreaterThanOrEqual(70)
    expect(p.description.length).toBeLessThanOrEqual(160)
    const all = [p.intro, ...p.sections.flatMap(s => [s.body, ...(s.bullets ?? [])]), ...p.faq.flatMap(f => [f.q, f.a])].join(' ')
    // Rakam + yüzde ya da "binlerce" gibi kanıtsız sayı iddiası yok.
    expect(all).not.toMatch(/%\s?\d|\d+\s?%|binlerce|yüzlerce öğretmen/i)
  })
})
