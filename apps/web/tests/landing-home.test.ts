import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { LandingPage } from '@/components/marketing/landing-page'
import { HOME_FAQS } from '@/components/marketing/faq-section'

// ANA SAYFA (web-ux-plan §3, §4): 7 bölüm, 700 kelimenin altı. Eskiden 13
// bölüm ve 1.500 kelimeydi; öğretmen fiyata ulaşana kadar yoruluyordu.
vi.mock('next/navigation', () => ({ usePathname: () => '/', useRouter: () => ({ push: () => {} }) }))

const html = renderToStaticMarkup(createElement(LandingPage))
/** Navbar ve alt bilgi dışındaki, kapalı kutularda durmayan metin. */
const body = html.slice(html.indexOf('<main'), html.indexOf('</main>'))
const text = body
  .replace(/<details[^>]*>(\s*<summary[\s\S]*?<\/summary>)[\s\S]*?<\/details>/g, '$1')
  .replace(/<svg[\s\S]*?<\/svg>/g, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ')

describe('ana sayfa', () => {
  it('7 bölüm ve 700 kelimenin altı', () => {
    expect(body.match(/<section/g)).toHaveLength(7)
    expect(text.trim().split(' ').length).toBeLessThan(700)
  })
  it('"kart yok" sözü yalnız ilk ekranda ve fiyatta', () => {
    expect(text.match(/kart(ı)? iste/gi)).toHaveLength(2)
    expect(html.match(/kart(ı)? istem/gi)!.length).toBeLessThanOrEqual(2 + HOME_FAQS.length)
  })
  it('fiyat önce öğrenci başına, toplam aynı netlikte; varsayılan 5 öğrenci', () => {
    expect(body).toMatch(/id="pricing-students"[^>]*value="5"|value="5"[^>]*id="pricing-students"/)
    expect(text).toContain('5 öğrenciyle 12 ay kullanırsınız, süre bitince kendiliğinden yenilenmez.')
    expect(text.indexOf('öğrenci başına aylık')).toBeLessThan(text.indexOf('KDV dahil'))
    expect(text).toMatch(/toplam/i)
  })
  it('7 soru, kalanı özellikler sayfasında; iç bağlantılar durur', () => {
    expect(HOME_FAQS).toHaveLength(7)
    for (const id of ['karsilastir', 'fiyatlar', 'sss']) expect(body).toContain(`id="${id}"`)
    expect(body).toContain('href="/ozellikler#sss"')
  })
})
