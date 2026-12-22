import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { ApprovalGroup } from '@iz/shared/loaders/teacher-approvals'
import { SubmissionList } from '@/app/(dashboard)/teacher/submission-list'

vi.mock('@/app/(dashboard)/teacher/students/[studentId]/homework-actions', () => ({}))
vi.mock('@/app/(dashboard)/teacher/actions', () => ({}))

// ONAY SATIRI (web-ux-plan C4, G2): öğrenci + kitap tek satır.

const NOW = Date.parse('2026-12-22T12:00:00+03:00')
const group = (over: Partial<ApprovalGroup> = {}): ApprovalGroup => ({
  key: 's1:k1',
  batchTitle: 'Hafta 3',
  dueDate: '2026-12-18',
  studentId: 's1',
  studentName: 'Örnek Öğrenci',
  bookTitle: 'Biyoloji',
  trackingMode: 'page',
  what: 'Sinir Sistemi, sayfa 2–10',
  submittedAt: '2026-12-20T09:00:00Z',
  count: 9,
  items: [],
  ...over,
})
const html = (props: Partial<Parameters<typeof SubmissionList>[0]> = {}) =>
  renderToStaticMarkup(createElement(SubmissionList, { groups: [group()], now: NOW, ...props }))
const text = (s: string) => s.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|')

describe('onay bekleyen satır', () => {
  it('dokuz sayfa tek satır: kim, hangi sayfalar, kaç sayfa, ne zaman', () => {
    const out = html()
    expect(out.match(/<li /g)).toHaveLength(1)
    expect(text(out)).toContain('Örnek Öğrenci')
    expect(text(out)).toContain('Sinir Sistemi, sayfa 2–10')
    expect(text(out)).toContain('9 sayfa')
    expect(text(out)).toContain('Biyoloji')
    expect(text(out)).toContain('2 gün önce')
  })

  it('dairede ad ve soyadın baş harfi yazar, mobildeki gibi', () => {
    expect(text(html({ groups: [group({ studentName: 'ismail kaya' })] }))).toContain('|İK|')
  })

  it('ne zaman gönderildiği satır sonunda ortadan bölünmez', () => {
    expect(html()).toContain('<span class="whitespace-nowrap">2 gün önce gönderildi</span>')
    expect(html()).toMatch(/ <span class="[^"]*whitespace-nowrap[^"]*">· 9 sayfa<\/span>/)
  })

  it('düğmeler hangi işi etkilediğini ekran okuyucuya da söyler', () => {
    expect(html()).toContain('aria-label="Onayla: Örnek Öğrenci, Sinir Sistemi, sayfa 2–10"')
    expect(html()).toContain('aria-label="Geri gönder: Örnek Öğrenci, Sinir Sistemi, sayfa 2–10"')
  })

  it('tek tek seçim yalnız birden çok çalışmada sunulur', () => {
    expect(text(html())).toContain('Tek tek seç')
    expect(text(html({ groups: [group({ count: 1, what: 'Sinir Sistemi, sayfa 2' })] }))).not.toContain('Tek tek seç')
  })

  it('telefonda düğmeler alta iner, satır kart kenarına yapışmaz (G2)', () => {
    const row = html().match(/<li class="([^"]*)"/)?.[1]
    expect(row).toMatch(/(^| )px-[1-9]/)
    expect(row).toContain('flex-wrap')
    expect(html()).toContain('max-sm:w-full')
  })

  it('tablette yazıya yer kalmazsa düğmeler alta iner, "test 1–5" bölünmez', () => {
    expect(html()).toContain('sm:basis-64')
  })

  it('öğrenci sayfasında ad tekrar edilmez', () => {
    expect(text(html({ showStudent: false }))).not.toContain('|Örnek Öğrenci|')
  })
})

describe('geciken satır', () => {
  it('ne kadar geciktiğini söyler, onay düğmesi yoktur', () => {
    const out = html({ mode: 'overdue' })
    expect(text(out)).toContain('4 gündür gecikiyor')
    expect(text(out)).toContain('Hafta 3')
    expect(out).not.toContain('Onayla')
  })
})
