import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest'
import type { StudentBatch, StudentHomeworkItem } from '@iz/shared/loaders/student-homework'
import { HomeworkList } from '@/app/(dashboard)/student/homework-list'

vi.mock('@/app/(dashboard)/student/haftam/actions', () => ({}))

// ÖĞRENCİNİN ÖDEV KARTI (web-ux-plan O2, O3, O7): ödev ve kitap başına tek
// kart, tek söz ("Bitirdim"), üstü çizili yazı yok.

beforeAll(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-23T09:00:00Z'))
})
afterAll(() => vi.useRealTimers())

const item = (no: number, status: string, over: Partial<StudentHomeworkItem> = {}): StudentHomeworkItem => ({
  id: `i-${no}`,
  status,
  completed_at: null,
  teacher_note: null,
  rejected_at: null,
  submitted_at: null,
  book_id: 'kitap-1',
  books: { title: 'Biyoloji', subject: 'Biyoloji', tracking_mode: 'page' },
  book_sections: { id: 'b1', title: 'Sinir Sistemi', order_index: 1 },
  book_tests: { id: `t-${no}`, title: `${no}. sayfa`, order_index: no, page_start: no },
  ...over,
})
const pages = (from: number, to: number, status: string) =>
  Array.from({ length: to - from + 1 }, (_, i) => item(from + i, status))

const batch = (homework_items: StudentHomeworkItem[], over: Partial<StudentBatch> = {}): StudentBatch => ({
  id: 'odev-1',
  title: 'Hafta 3',
  description: null,
  due_date: '2026-12-19',
  status: 'active',
  weekly_flow_id: null,
  homework_items,
  ...over,
})
const html = (...items: StudentHomeworkItem[][]) =>
  renderToStaticMarkup(createElement(HomeworkList, { batches: items.map((i, n) => batch(i, { id: `odev-${n}` })) }))
const text = (s: string) => s.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|').replace(/&#x27;/g, "'")

describe('ödev kartı', () => {
  const example = html([...pages(4, 8, 'pending_approval'), ...pages(9, 27, 'pending')])

  it('24 sayfa tek karttır; sayfalar tek tek dizilmez (O2)', () => {
    expect(text(example)).toContain('Sinir Sistemi, sayfa 4–27')
    expect(text(example)).toContain("24 sayfanın 5'i gönderildi, onay bekliyor. 19 sayfa gecikti.")
    expect(text(example)).toContain('sayfa 9–27')
    expect(example).not.toContain('9. sayfa')
  })

  it('tek dokunuşta hepsi, ya da şu sayfaya kadar', () => {
    expect(example).toContain('aria-label="Hepsini bitirdim: Sinir Sistemi, sayfa 9–27"')
    expect(text(example)).toContain('Şu sayfaya kadar')
    expect(example).toContain('inputMode="numeric"')
  })

  it('tek söz: "Bitirdim" (O3)', () => {
    expect(text(example)).not.toMatch(/Onaya [Gg]önder|Tümünü gönder|Yeniden [Gg]önder/)
  })

  it('biten iş hata gibi durmaz: üstü çizili yazı yok, defter bir kez sorulur (O7)', () => {
    expect(example).not.toContain('line-through')
    // İş sürerken sorulmaz; hepsi gönderilince bir kez.
    expect(example).not.toContain('hata-defteri/yeni')
    const done = html([item(4, 'pending_approval'), item(5, 'pending_approval')])
    expect(done.match(/hata-defteri\/yeni/g)).toHaveLength(1)
    expect(done).toContain('href="/student/hata-defteri/yeni?kitap=kitap-1"')
  })

  it('gönderilen iş karttan geri alınabilir', () => {
    expect(text(example)).toContain('Geri al (5 sayfa)')
  })

  it('tek iş kaldıysa yalnız "Bitirdim"', () => {
    const out = html([item(4, 'completed'), item(5, 'pending')])
    expect(out).toContain('aria-label="Bitirdim: Sinir Sistemi, sayfa 5"')
    expect(text(out)).not.toMatch(/Hepsini|Şu sayfaya kadar/)
  })

  it('test numarası bölümde baştan başlıyorsa listeden seçilir', () => {
    const test = (no: number, id: string, title: string) =>
      item(no, 'pending', {
        id: `${id}-${no}`,
        books: { title: 'Matematik', subject: 'Matematik', tracking_mode: 'test' },
        book_sections: { id, title, order_index: id === 'turev' ? 1 : 2 },
      })
    const out = html([test(1, 'turev', 'Türev'), test(2, 'turev', 'Türev'), test(1, 'limit', 'Limit')])
    expect(text(out)).toContain('Şu teste kadar')
    expect(out).toContain('<option value="limit-1">Limit, test 1</option>')
    expect(out).not.toContain('inputMode="numeric"')
  })

  it('öğretmenin notu ayrıntı açılmadan okunur', () => {
    const back = { rejected_at: '2026-12-20T09:00:00Z', teacher_note: 'Son iki soruyu tekrar çöz.' }
    const out = text(html([item(9, 'pending', back), item(10, 'pending', back), item(11, 'pending')]))
    expect(out).toContain('Tekrar bak: Sinir Sistemi, sayfa 9–10')
    expect(out.match(/Son iki soruyu tekrar çöz\./g)).toHaveLength(1)
  })

  it('onaylanan ödevde yapılacak bir şey yoktur (R7-06.04)', () => {
    const out = text(html(pages(4, 8, 'completed')))
    expect(out).toContain('5 sayfanın hepsi tamamlandı.')
    expect(out).not.toMatch(/Bitirdim|bitirdim|Geri al|Çalıştığım gün/)
  })

  it('iki kitaplı ödevde her kitabın kendi satırı ve düğmesi olur', () => {
    const fizik = item(1, 'pending', { id: 'f-1', book_id: 'kitap-2', books: { title: 'Fizik', subject: 'Fizik', tracking_mode: 'test' } })
    const out = html([...pages(4, 5, 'pending'), fizik])
    expect(text(out)).toContain('Biyoloji')
    expect(text(out)).toContain('Fizik')
    expect(out.match(/Çalıştığım gün/g)?.length).toBe(1)
    expect(out.match(/role="progressbar"/g)).toHaveLength(2)
  })
})
