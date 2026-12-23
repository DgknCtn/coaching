import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { BookOpen } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { AuthShell } from '@/components/shared/auth-shell'
import { EmptyState } from '@/components/shared/empty-state'
import { Mascot } from '@/components/shared/mascot'
import { MetricTiles } from '@/components/shared/metric-tiles'
import { WeekTrail } from '@/components/shared/week-trail'
import { CardTitle } from '@/components/ui/card'

// HAFTANIN İZİ VE SİNCAP (web-ux-plan §8). Hesap ortak pakette sınanıyor;
// burada çizimin onu doğru gösterdiği.

const days = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'].map((date, i) => ({
  date,
  total: i < 5 ? 3 : 0,
  done: [3, 3, 0, 1, 0, 0, 0][i],
}))
const trail = (props: Partial<Parameters<typeof WeekTrail>[0]> = {}) => renderToStaticMarkup(createElement(WeekTrail, { days, today: '2026-12-24', ...props }))
const count = (html: string, re: RegExp) => (html.match(re) ?? []).length

describe('WeekTrail', () => {
  it('ekran okuyucuya tek cümle; çizim ve gün adları ayrıca okunmaz', () => {
    const html = trail()
    expect(html).toMatch(/^<div role="img" aria-label="Pazartesi, salı bitti\. Çarşamba boş geçti\. Bugün perşembe, 3 çalışmanın 1&#x27;i tamam\."/)
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/)
  })
  it('yedi gün adı görünür, bugün koyu', () => {
    const html = trail()
    for (const d of ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']) expect(html).toContain(`>${d}<`)
    expect(html).toMatch(/font-bold[^>]*>Per</)
  })
  it('biten günler onaylı; boş geçen günün iki yanında iz yok', () => {
    const html = trail()
    expect(count(html, /data-day="done"/g)).toBe(2)
    expect(count(html, /data-trail="solid"/g)).toBe(1)
  })
  it('küçük boyda gün adı ve yol yok, cümle var', () => {
    const html = trail({ size: 'sm' })
    expect(html).toContain('aria-label="Pazartesi, salı bitti.')
    expect(html).not.toContain('>Per<')
    expect(count(html, /data-day=/g)).toBe(7)
  })
  it('gün yoksa hiç çizilmez', () => {
    expect(trail({ days: [] })).toBe('')
  })
})

describe('Mascot', () => {
  it('süstür: boş alt metin; çizimi olmayan poz "hold"a düşer', () => {
    const html = renderToStaticMarkup(createElement(Mascot, { pose: 'sleep', height: 120 }))
    expect(html).toContain('alt=""')
    expect(decodeURIComponent(html)).toContain('/brand/mascot-hold.webp')
  })
})

describe('EmptyState', () => {
  const empty = (props: object) => renderToStaticMarkup(createElement(EmptyState, { icon: BookOpen, title: 'Henüz kitap yok', ...props }))
  it('maskot verilirse simge yerine sincap', () => {
    const html = empty({ mascot: 'search' })
    expect(decodeURIComponent(html)).toContain('mascot-hold.webp')
    expect(html).not.toContain('<svg')
  })
  it('verilmezse simge kalır (tablo ve listeler)', () => {
    expect(empty({})).toContain('<svg')
  })
})

// Çocuk ayrı değişmez olarak: createElement'in tipi zorunlu children'ı üçüncü
// değişkenden saymıyor.
const shell = { title: 'Giriş', description: 'd', children: 'form' }

describe('Başlık yazı tipi', () => {
  // h1–h3 globals.css'ten alır; başlık görevindeki div ve p ayrıca söylenir.
  it('kart başlığı ve giriş sloganı da Bricolage', () => {
    expect(renderToStaticMarkup(createElement(CardTitle, null, 'Bu Hafta'))).toMatch(/class="[^"]*font-heading[^"]*">Bu Hafta/)
    const html = renderToStaticMarkup(createElement(AuthShell, shell))
    expect(html).toMatch(/<p class="[^"]*font-heading[^"]*">Geride kalan öğrenciyi/)
  })
  it('giriş panelinde sincap var, marka dışı renk yok', () => {
    const html = renderToStaticMarkup(createElement(AuthShell, shell))
    expect(html).toContain('mascot-wave')
    expect(html).not.toMatch(/emerald/)
  })
})

describe('MetricTiles', () => {
  // 390 px'te "Öğrenciden Teslim Edilen" "Öğrencide…" diye kesiliyordu.
  it('sayının adı kesilmez; telefonda yer kaplayan süs simgesi çizilmez', () => {
    const html = renderToStaticMarkup(createElement(MetricTiles, { metrics: [{ label: 'Öğrenciden Teslim Edilen', value: 12, hint: '4 öğrenci · kontrol bekliyor', icon: BookOpen }] }))
    expect(html).not.toMatch(/truncate/)
    expect(html).toMatch(/<span aria-hidden="true" class="hidden [^"]*sm:flex/)
  })
})
