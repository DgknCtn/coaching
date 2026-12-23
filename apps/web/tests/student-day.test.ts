import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { HaftamCard } from '@iz/shared/haftam'
import type { HaftamView } from '@iz/shared/loaders/haftam'

// ÖĞRENCİNİN GÜNÜ (web-ux-plan §2.5 O3, O4, O7): önce bugünün işi, ilk iş
// büyük, biten iş üstü çizilmeden yeşil onayla altta. Mobildeki sırayla aynı.

vi.mock('@/app/(dashboard)/student/haftam/actions', () => ({}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }))

const work = (id: string, submitted: boolean) => ({
  id, bookTitle: 'Biyoloji', subject: 'Biyoloji', sectionTitle: 'Sinir Sistemi', testTitle: `${id}. sayfa`, plannedForDate: null, submitted,
  approved: false, returned: false, lateAdded: false, bookId: 'k1', sectionId: 'b1', note: null, teacherNote: null,
})
const card = (key: string, title: string, submitted = false, n = 1): HaftamCard =>
  ({ key, bookTitle: title, subject: title, sectionTitle: 'Bölüm', unitLabel: `sf. ${key}`, works: Array.from({ length: n }, (_, i) => work(`${key}${i}`, submitted)),
    submitted, approved: false, hasReturned: false, lateAdded: false }) as unknown as HaftamCard
const day = (date: string, weekday: number, cards: HaftamCard[] = []) => ({ date, weekday, delivered: 0, planned: cards.length, cards, tasks: [], dayNote: null, personalItems: [] })
const view = (today: HaftamCard[], unplanned: HaftamCard[] = []) =>
  ({
    today: '2026-12-23', dueText: 'Son teslim: 27 Aralık Pazar', flowId: 'f1', courses: [], poolTasks: [], unplanned,
    days: [day('2026-12-22', 2), day('2026-12-23', 3, today), day('2026-12-24', 4, [card('9', 'Kimya')])],
    trail: ['2026-12-22', '2026-12-23', '2026-12-24'].map(date => ({ date, total: 1, done: 0 })),
  }) as unknown as HaftamView

async function html(v: HaftamView) {
  const { HaftamClient } = await import('@/app/(dashboard)/student/haftam/haftam-client')
  return renderToStaticMarkup(createElement(HaftamClient, { view: v }))
}
/** Günün kartı; altta kapalı duran haftanın tamamı sayılmaz. */
const dayPart = (out: string) => out.slice(out.indexOf('data-gun'), out.indexOf('Haftanın tamamı'))

describe('Öğrencinin günü', () => {
  it('yalnız bugünün işi, açık olan önce, biten altta ve üstü çizili değil', async () => {
    const out = dayPart(await html(view([card('1', 'Tarih', true), card('2', 'Fizik')])))
    expect(out.indexOf('Fizik')).toBeLessThan(out.indexOf('Tarih'))
    expect(out).toContain('1/2')
    expect(out).not.toContain('Kimya')
    expect(out).not.toContain('line-through')
  })
  it('düğmenin adı her yerde Bitirdim', async () => {
    const out = await html(view([card('2', 'Fizik')]))
    expect(out).toContain('Bitirdim')
    expect(out).not.toMatch(/Onaya gönder|Teslim Ettiğin|Resmi son teslim/i)
  })
  it('bugüne iş konmadıysa sıradaki iş günsüzlerden gelir', async () => {
    const out = dayPart(await html(view([], [card('5', 'Coğrafya', false, 3)])))
    expect(out).toContain('Bugüne iş koymadın. Sıradaki işin bu:')
    expect(out).toContain('Coğrafya')
  })
  it('çok sayfalı işte "şuraya kadar" bitirilebilir', async () => {
    expect(dayPart(await html(view([card('5', 'Coğrafya', false, 3)])))).toContain('Şuraya kadar bitirdim')
  })
  it('sayaç kutusu yok, haftanın tek cümlesi var', async () => {
    const out = await html(view([card('1', 'Tarih', true), card('2', 'Fizik')]))
    expect(out).toContain('1/3 çalışma bitti')
    expect(out).not.toContain('Haftalık Özet')
  })
})
