import { describe, expect, it } from 'vitest'
import { pendingUpTo, workCards, type CardItem } from '../src/work-cards'
import { upToLabel, workSentence } from '../src/work-summary'

// ÖĞRENCİNİN ÖDEV KARTI (web-ux-plan O2): 24 sayfalık ödev 24 satır değil
// tek karttır. Web ve mobil aynı kartı çizer.

const today = new Date('2026-12-23T09:00:00Z')

function item(id: string, status: string, over: Partial<CardItem> & { no?: number | null; bolum?: string; kitap?: string; mode?: string } = {}): CardItem {
  const { no = Number(id), bolum = 'Sinir Sistemi', kitap = 'Biyoloji', mode = 'page', ...rest } = over
  return {
    id,
    status,
    rejected_at: null,
    teacher_note: null,
    book_id: kitap,
    books: { title: kitap, tracking_mode: mode },
    book_sections: { id: bolum, title: bolum, order_index: bolum === 'Limit' ? 2 : 1 },
    book_tests: { id: `t-${id}`, title: `Birim ${id}`, order_index: no, page_start: null },
    ...rest,
  }
}

const pages = (from: number, to: number, status: string) =>
  Array.from({ length: to - from + 1 }, (_, i) => item(String(from + i), status))

const card = (items: CardItem[], opts = {}) => workCards({ due_date: '2026-12-19', homework_items: items }, { today, ...opts })

describe('workCards', () => {
  it('24 sayfa tek karttır ve üç rolün cümlesini taşır (§2.0)', () => {
    const cards = card([...pages(9, 27, 'pending'), ...pages(4, 8, 'pending_approval')])
    expect(cards).toHaveLength(1)
    const [c] = cards
    expect(c.what).toBe('Sinir Sistemi, sayfa 4–27')
    expect(workSentence(c.summary)).toBe("24 sayfanın 5'i gönderildi, onay bekliyor. 19 sayfa gecikti.")
    expect(c.items.map(i => i.id)).toEqual(pages(4, 27, '').map(i => i.id))
    expect(c.pending).toHaveLength(19)
    expect(c.submitted).toHaveLength(5)
  })

  it('kitap başına kart; iptal edilen çalışma hiçbirine girmez', () => {
    const cards = card([
      item('1', 'pending', { kitap: 'Türkçe' }),
      item('2', 'pending', { kitap: 'Fizik' }),
      item('3', 'cancelled', { kitap: 'Kimya' }),
    ])
    expect(cards.map(c => c.bookTitle)).toEqual(['Fizik', 'Türkçe'])
    expect(workCards({ due_date: null, homework_items: null })).toEqual([])
  })

  it('geri gönderilenler aynı notta birleşir; gönderilmiş işin eski notu görünmez', () => {
    const back = { rejected_at: '2026-12-20T10:00:00Z' }
    const [c] = card([
      item('5', 'pending', { ...back, teacher_note: 'Son iki soruyu tekrar çöz.' }),
      item('6', 'pending', { ...back, teacher_note: 'Son iki soruyu tekrar çöz.' }),
      item('9', 'pending', back),
      item('10', 'pending_approval', { ...back, teacher_note: 'Eski not' }),
    ])
    expect(c.returned).toEqual([
      { what: 'Sinir Sistemi, sayfa 5–6', note: 'Son iki soruyu tekrar çöz.' },
      { what: 'Sinir Sistemi, sayfa 9', note: null },
    ])
  })

  it('kalan sayfalar yazar; tek bölümde bölüm adı tekrar edilmez', () => {
    expect(card([...pages(4, 8, 'pending_approval'), ...pages(9, 27, 'pending')])[0].remaining).toBe('sayfa 9–27')
    const [c] = card([
      item('1', 'completed', { bolum: 'Türev', mode: 'test' }),
      item('2', 'pending', { bolum: 'Türev', mode: 'test' }),
      item('3', 'pending', { bolum: 'Limit', mode: 'test' }),
    ])
    expect(c.remaining).toBe('Türev, test 2 · Limit, test 3')
    // Hiçbiri yapılmadıysa kalan, işin kendisidir; hepsi gittiyse kalan yok.
    expect(card(pages(4, 6, 'pending'))[0].remaining).toBeNull()
    expect(card(pages(4, 6, 'completed'))[0].remaining).toBeNull()
  })

  it('çevrimdışı kuyruktaki iş yeniden gönderilmez', () => {
    const [c] = card(pages(4, 6, 'pending'), { queued: new Set(['5']) })
    expect(c.pending.map(i => i.id)).toEqual(['4', '6'])
    expect(c.queued.map(i => i.id)).toEqual(['5'])
  })
})

describe('"Şu sayfaya kadar bitirdim"', () => {
  it('sayfa numarası kitap geneli olduğu için sayı yazılır', () => {
    const [c] = card([...pages(4, 8, 'pending_approval'), ...pages(9, 27, 'pending')])
    expect(c.upTo).toBe('number')
    expect(pendingUpTo(c, 12).map(i => i.id)).toEqual(['9', '10', '11', '12'])
    expect(pendingUpTo(c, 8)).toEqual([])
    expect(pendingUpTo(c, 99)).toHaveLength(19)
    expect(pendingUpTo(c, NaN)).toEqual([])
  })

  it('test numarası her bölümde baştan başlar: çok bölümde listeden seçilir', () => {
    const test = (id: string, no: number, bolum: string) => item(id, 'pending', { no, bolum, mode: 'test' })
    const [c] = card([test('t1', 1, 'Türev'), test('t2', 2, 'Türev'), test('l1', 1, 'Limit'), test('l2', 2, 'Limit')])
    expect(c.upTo).toBe('list')
    expect(pendingUpTo(c, 'l1').map(i => i.id)).toEqual(['t1', 't2', 'l1'])
    expect(pendingUpTo(c, 'yok')).toEqual([])
    const [tek] = card([test('t1', 1, 'Türev'), test('t2', 2, 'Türev')])
    expect(tek.upTo).toBe('number')
  })

  it('tek iş kaldıysa sorulmaz; numarası olmayan iş listeden seçilir', () => {
    expect(card([item('4', 'pending'), item('5', 'completed')])[0].upTo).toBeNull()
    expect(card([item('4', 'pending', { no: null }), item('5', 'pending', { no: null })])[0].upTo).toBe('list')
  })

  it.each([
    ['page', 'Şu sayfaya kadar'],
    ['test', 'Şu teste kadar'],
    ['section', 'Şu bölüme kadar'],
    ['step', 'Şu adıma kadar'],
    ['trial', 'Şu denemeye kadar'],
  ])('%s: %s', (mode, label) => {
    expect(upToLabel(mode)).toBe(label)
  })
})
