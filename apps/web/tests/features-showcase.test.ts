import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  CATEGORIES,
  FEATURES,
  featuredFeatures,
  featuresOf,
  publicCategories,
  publicFeatures,
} from '@/lib/features/catalog'
import { MOCK_LABEL } from '@/components/marketing/features/mock-meta'
import { FAQS, HOME_FAQS } from '@/components/marketing/faq-section'
import { MARKETING_EVENTS, marketingEventSchema, deviceFromWidth } from '@/lib/marketing/events'
import { PUBLIC_ROUTES } from '@/lib/brand'
import { normalizeSignupSource } from '@/lib/signup-source'
import { readRepo } from './helpers/repo'
import { isPublicPath } from '@/lib/route-access'

// FEATURE SHOWCASE PRD — kabul kriterleri (§17) ve riskler (§16).

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

describe('özellik kataloğu', () => {
  it('id ve slug’lar tekil; kategori anchor’ları özellik anchor’larıyla çakışmaz', () => {
    const ids = FEATURES.map(f => f.id)
    const slugs = [...FEATURES.map(f => f.slug), ...CATEGORIES.map(c => c.slug)]
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(slugs).size).toBe(slugs.length)
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9-]+$/)
  })

  it('her özelliğin kategorisi var; PRD’nin 8 kategorisinin hepsi herkese açık', () => {
    const cats = new Set(CATEGORIES.map(c => c.id))
    for (const f of FEATURES) expect(cats.has(f.category), f.id).toBe(true)
    expect(publicCategories()).toHaveLength(8)
    for (const c of publicCategories()) expect(featuresOf(c.id).length, c.slug).toBeGreaterThan(0)
  })

  it('planlanan özellikler herkese açık listede YOK (PRD Risk 2)', () => {
    const shown = new Set(publicFeatures().map(f => f.id))
    for (const f of FEATURES.filter(x => x.status === 'planned' || x.status === 'archived')) {
      expect(shown.has(f.id), f.id).toBe(false)
    }
    expect(featuredFeatures().every(f => f.status === 'available')).toBe(true)
  })

  it('anasayfa önizlemesi 5–7 kart (PRD §8.3)', () => {
    expect(featuredFeatures().length).toBeGreaterThanOrEqual(5)
    expect(featuredFeatures().length).toBeLessThanOrEqual(7)
  })

  it('herkese açık her özelliğin içeriği dolu; her kategori ekranının etiketi var', () => {
    for (const f of publicFeatures()) {
      expect(f.benefit.length, f.id).toBeGreaterThan(10)
      expect(f.bullets.length, f.id).toBeGreaterThan(0)
    }
    for (const c of CATEGORIES) {
      expect(c.mocks.length, c.slug).toBeGreaterThan(0)
      for (const m of c.mocks) expect(MOCK_LABEL[m], m).toBeTruthy()
    }
  })

  it('ürünün desteklemediği ekip özelliği tanıtılmıyor', () => {
    const text = JSON.stringify(publicFeatures()).toLocaleLowerCase('tr')
    expect(text).not.toMatch(/ekip üyesi|öğretmen davet|çoklu öğretmen/)
  })
})

describe('/ozellikler sayfası', () => {
  const page = read('app/ozellikler/page.tsx')

  it('fiyat anasayfadaki AYNI bileşenden; sayfada kopya fiyat yok (PRD §7.3/16)', () => {
    // Fiyat ayarı (185) sayfa tarafından okunup aynı bileşene verilir.
    expect(page).toMatch(/<PricingSection pricing=\{pricing\} \/>/)
    expect(page).not.toMatch(/formatKurus|quote\(|₺|\bTL\b/)
  })

  it('herkese açık yol, site haritasında ve kendi metadata’sı var', () => {
    expect(isPublicPath('/ozellikler')).toBe(true)
    expect(PUBLIC_ROUTES.some(r => r.path === '/ozellikler')).toBe(true)
    expect(page).toMatch(/İZ Özellikleri \| Öğrenci, Ödev ve Kitap Takibi/)
    expect(page).toMatch(/canonical: '\/ozellikler'/)
  })

  it('navbar ve footer /ozellikler’e bağlanır', () => {
    // Tek dizi: masaüstü ve telefon menüsü aynı bağlantıları gösterir.
    const nav = read('components/marketing/navbar.tsx')
    expect(nav).toMatch(/\['Özellikler', '\/ozellikler'\]/)
    expect(nav.match(/NAV_LINKS\.map/g)).toHaveLength(2)
    const footer = read('components/marketing/footer.tsx')
    for (const a of ['/ozellikler"', '/ozellikler#ogretmen', '/ozellikler#ogrenci', '/ozellikler#veli']) {
      expect(footer.includes(a), a).toBe(true)
    }
  })

  it('kayıt kaynakları tanınıyor', () => {
    expect(normalizeSignupSource('ozellikler')).toBe('ozellikler')
    expect(normalizeSignupSource('onizleme')).toBe('onizleme')
  })
})

describe('büyük özelliklerin kendi sayfası (web-ux-plan §3)', () => {
  it('her kategorinin yolu herkese açık ve site haritasında', () => {
    for (const c of publicCategories()) expect(isPublicPath(`/ozellikler/${c.slug}`), c.slug).toBe(true)
    expect(isPublicPath('/ozellikler/olmayan/alt')).toBe(false)
    expect(read('app/sitemap.ts')).toMatch(/publicCategories\(\)/)
  })
  it('liste sayfası her kategoriye ve özelliğe eski adresiyle de ulaştırır', () => {
    const list = read('components/marketing/features/category-list.tsx')
    expect(list).toMatch(/id=\{c\.slug\}/)
    expect(list).toMatch(/id=\{f\.slug\}/)
    expect(list).toMatch(/\/ozellikler\/\$\{c\.slug\}/)
  })
})

describe('SSS', () => {
  it('anasayfa kısa listeyi, /ozellikler bütün soruları gösterir; FAQPage görünen soruyla aynı', () => {
    expect(HOME_FAQS.length).toBeLessThan(FAQS.length)
    expect(HOME_FAQS.every(f => FAQS.includes(f))).toBe(true)
    expect(read('app/ozellikler/page.tsx')).toMatch(/FAQS\.map/)
    expect(read('components/marketing/structured-data.tsx')).toMatch(/HOME_FAQS\.map/)
  })

  it('sayısal taahhütler sabitlerden geliyor (elle yazılmış süre/sınır yok)', () => {
    const src = read('components/marketing/faq-section.tsx')
    expect(src).toMatch(/\$\{TRIAL_DAYS\}/)
    expect(src).toMatch(/\$\{TRIAL_STUDENT_LIMIT\}/)
    // Paket sınırı ve fiyatı veritabanından gelir; SSS sayı vermez.
    expect(src).toMatch(/\$\{REFUND_DAYS\}/)
    expect(src).not.toMatch(/₺|\d+ TL/)
  })
})

describe('pazarlama olayları (PRD §14)', () => {
  it('geçerli olay kabul, bilinmeyen olay ve fazladan alan (kişisel veri) reddedilir', () => {
    expect(marketingEventSchema.safeParse({ event: 'features_page_view', page: 'features', device: 'mobile' }).success).toBe(true)
    expect(marketingEventSchema.safeParse({ event: 'baska_olay' }).success).toBe(false)
    expect(marketingEventSchema.safeParse({ event: 'feature_cta_click', email: 'a@b.com' }).success).toBe(false)
    expect(marketingEventSchema.safeParse({ event: 'feature_cta_click', cta: 'Ali Veli' }).success).toBe(false)
  })

  it('cihaz kırılımları PRD §9.1 ile aynı', () => {
    expect(deviceFromWidth(320)).toBe('mobile')
    expect(deviceFromWidth(768)).toBe('tablet')
    expect(deviceFromWidth(1024)).toBe('desktop')
  })

  it('migration 158: CHECK listesi = uygulama listesi; RLS açık, politika ve anon yetkisi yok', () => {
    const sql = readRepo('supabase/migrations/158_marketing_events.sql')
    const block = sql.slice(sql.indexOf('event       TEXT NOT NULL CHECK'), sql.indexOf(')),', sql.indexOf('event       TEXT NOT NULL CHECK')))
    const inSql = [...block.matchAll(/'([a-z_]+)'/g)].map(m => m[1]).sort()
    expect(inSql).toEqual([...MARKETING_EVENTS].sort())
    expect(sql).toMatch(/ALTER TABLE public\.marketing_events ENABLE ROW LEVEL SECURITY/)
    expect(sql).not.toMatch(/CREATE POLICY/)
    expect(sql).not.toMatch(/GRANT[^;]*TO\s+anon/i)
    expect(sql).toMatch(/is_platform_admin\(\)/)
  })

  it('olay tablosuna kişisel veri sütunu yok', () => {
    const sql = readRepo('supabase/migrations/158_marketing_events.sql').toLowerCase()
    for (const col of ['ip ', 'user_id', 'profile_id', 'email', 'cookie']) expect(sql.includes(col), col).toBe(false)
  })
})
