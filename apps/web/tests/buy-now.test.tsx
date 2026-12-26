import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_PACKAGES } from '@iz/shared/license-packages'
import { buyHref, choiceHref, packageChoice } from '@/lib/billing/package-choice'

const nav = vi.hoisted(() => ({ redirect: vi.fn() }))
const core = vi.hoisted(() => ({ registerTeacher: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: () => {} }),
  redirect: nav.redirect,
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({}) }))
vi.mock('@/lib/auth/register-core', () => ({ registerTeacher: core.registerTeacher }))
vi.mock('@/lib/referral', () => ({ readReferralCode: async () => null, clearReferralCode: async () => {} }))

import { registerAction } from '@/app/(auth)/actions'
import { RegisterForm } from '@/app/(auth)/register/register-form'
import { PackagePicker } from '@/components/billing/package-picker'
import { PackagePricingSection } from '@/components/marketing/package-pricing-section'

describe('paket seçimi adreste taşınır', () => {
  it('yazılan seçim aynen okunur', () => {
    const url = new URL(buyHref({ studentLimit: 10, months: 12 }), 'https://x.test')
    expect(url.pathname).toBe('/register')
    expect(url.searchParams.get('k')).toBe('fiyat')
    expect(packageChoice(Object.fromEntries(url.searchParams))).toEqual({ studentLimit: 10, months: 12 })
    expect(choiceHref('/kurulum/odeme', { studentLimit: 5, months: 1 })).toBe('/kurulum/odeme?paket=5&ay=1')
  })
  it('bozuk değer seçim sayılmaz', () => {
    for (const p of [{}, { paket: '10' }, { paket: '10', ay: '3' }, { paket: '-5', ay: '1' }, { paket: '1e1', ay: '1' }, { paket: ['5', '10'], ay: '1' }, { paket: '//x', ay: '12' }]) {
      expect(packageChoice(p)).toBeNull()
    }
  })
})

describe('kayıttan sonra', () => {
  beforeEach(() => {
    nav.redirect.mockClear()
    core.registerTeacher.mockResolvedValue({ ok: true, session: {} })
  })
  const register = (paket?: string, ay?: string) => registerAction('Ad Soyad', 'a@ornek.test', 'deneme-deger', undefined, undefined, 'fiyat', { paket, ay })

  it('hemen almak isteyen seçtiği paketle ödemeye gider', async () => {
    await register('20', '12')
    expect(nav.redirect).toHaveBeenCalledWith('/kurulum/odeme?paket=20&ay=12')
  })
  it('denemeyi seçen doğrudan panele girer', async () => {
    await register()
    expect(nav.redirect).toHaveBeenCalledWith('/teacher')
  })
})

describe('ekranlar', () => {
  it('fiyat bölümünde iki yol var: satın al ve ücretsiz dene', () => {
    const html = renderToStaticMarkup(createElement(PackagePricingSection, { packages: DEFAULT_PACKAGES }))
    expect(html).toMatch(/href="\/register\?k=fiyat&amp;paket=5&amp;ay=12"[^>]*>Hemen satın al/)
    expect(html).toMatch(/href="\/register\?k=fiyat"[^>]*>7 Gün Ücretsiz Başla/)
  })
  it('kayıt formu satın alana denemeyi değil seçtiği paketi söyler', () => {
    const buying = renderToStaticMarkup(createElement(RegisterForm, { choice: { studentLimit: 10, months: 12 } }))
    expect(buying).toContain('10 öğrenciye kadar, yıllık')
    expect(buying).toContain('Ödemeye geç')
    expect(buying).not.toContain('Kredi kartı gerekmez')
    expect(buying).toContain('/login?paket=10&amp;ay=12')
    const trial = renderToStaticMarkup(createElement(RegisterForm, { choice: null }))
    expect(trial).toContain('Kredi kartı gerekmez')
    expect(trial).toContain('7 Gün Ücretsiz Başla')
  })
  it('ödeme ekranı seçilen paketle açılır; sığmayan ya da olmayan paket seçilmez', () => {
    const open = (studentLimit: number, activeStudents = 0) =>
      renderToStaticMarkup(
        createElement(PackagePicker, { packages: DEFAULT_PACKAGES, onPurchase: async () => ({}), activeStudents, initial: { studentLimit, months: 12 } })
      )
    const checked = (html: string) => [...html.matchAll(/<input[^>]*>/g)].map(m => m[0]).filter(i => i.includes('checked=""')).map(i => i.match(/value="(\d+)"/)?.[1])
    expect(checked(open(20))).toEqual(['12', '20'])
    expect(checked(open(5, 7))).toEqual(['12', '10'])
    expect(checked(open(15))).toEqual(['12', '5'])
  })
})
