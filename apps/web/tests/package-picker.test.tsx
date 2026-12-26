import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_PACKAGES } from '@iz/shared/license-packages'
import { PackagePicker } from '@/components/billing/package-picker'
import { PackagePricingSection } from '@/components/marketing/package-pricing-section'

vi.mock('next/navigation', () => ({ usePathname: () => '/', useRouter: () => ({ push: () => {} }) }))

const picker = (props: Partial<Parameters<typeof PackagePicker>[0]> = {}) =>
  renderToStaticMarkup(createElement(PackagePicker, { packages: DEFAULT_PACKAGES, onPurchase: async () => ({}), ...props }))

describe('paket seçimi', () => {
  it('üç paket ve iki süre gösterir, serbest sayı alanı yok', () => {
    const html = picker()
    for (const n of [5, 10, 20]) expect(html).toContain(`${n} öğrenciye kadar`)
    expect(html).toContain('Aylık')
    expect(html).toContain('Yıllık')
    expect(html).not.toContain('type="number"')
  })
  it('öğrencilerin sığmadığı paket seçilemez, sığan en küçüğü seçili gelir', () => {
    const html = picker({ activeStudents: 7 })
    expect(html).toMatch(/<input[^>]*disabled=""[^>]*value="5"|<input[^>]*value="5"[^>]*disabled=""/)
    expect(html).toMatch(/<input[^>]*checked=""[^>]*value="10"|<input[^>]*value="10"[^>]*checked=""/)
    expect(html).toContain('7 aktif öğrenciniz var')
  })
  it('20 üzeri öğrencide satın alma değil iletişim gösterir', () => {
    const html = picker({ activeStudents: 24 })
    expect(html).toContain('mailto:')
    expect(html).not.toContain('Güvenli Ödemeye Geç')
  })
  it('partner indirimi tutar olarak görünür', () => {
    const html = picker({ partnerDiscount: { code: 'ABC', rate: 0.1 } })
    expect(html).toContain('ABC')
    expect(html).toContain('4.275')
  })
  it('ödeme öncesi yasal bilgi durur', () => {
    const html = picker()
    expect(html).toContain('KDV dahil')
    expect(html).toContain('/mesafeli-satis')
    expect(html).toContain('/on-bilgilendirme')
    expect(html).toContain('kendiliğinden yenilenmez')
  })
})

describe('vitrin', () => {
  it('ödeme ekranıyla aynı fiyatları gösterir', () => {
    const html = renderToStaticMarkup(createElement(PackagePricingSection, { packages: DEFAULT_PACKAGES }))
    expect(html).toContain('id="fiyatlar"')
    for (const s of ['37.050', '70.200', '132.600']) expect(html).toContain(s)
  })
})
