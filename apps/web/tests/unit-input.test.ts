import { describe, expect, it } from 'vitest'
import { describeSelection, parseUnitInput, sectionShortLabel } from '@/lib/unit-input'
import { mapBook, mapSection, mapTest, parkur } from './helpers/parkur'

const tests = (key: string, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => mapTest(`${key}${from + i}`, from + i, 'not_assigned'))

/** Her konu 1'den başlar. */
const perTopic = mapBook(
  [
    mapSection('a', 'Temel Kavramlar ve Doğruda Açılar', tests('a', 1, 3)),
    mapSection('b', 'İkizkenar Üçgen', tests('b', 1, 5)),
    mapSection('c', 'Eşkenar Üçgen', tests('c', 1, 5)),
  ],
  { trackingMode: 'test' }
)
/** Numara önceki konudan devam eder. */
const running = mapBook(
  [mapSection('a', 'Temel Kabul Testi', tests('a', 1, 1)), mapSection('b', 'Dik Üçgende Trigonometri', tests('b', 2, 8)), mapSection('c', 'Birim Çemberi', tests('c', 9, 11))],
  { trackingMode: 'test' }
)

const ids = (r: ReturnType<typeof parseUnitInput>) => (r.kind === 'ok' ? r.unitIds : r)

describe('parseUnitInput', () => {
  it('birden çok aralık; bölümü İZ bulur', () => {
    const r = parseUnitInput('2-26, 28-45, 70-82', parkur())
    expect(ids(r)).toHaveLength(25 + 18 + 13)
  })

  it('129-165: 155 bölüm arası, 36 sayfa', () => {
    expect(ids(parseUnitInput('129-165', parkur()))).toHaveLength(36)
  })

  it('numarası devam eden kitapta 6-9 yeter', () => {
    expect(ids(parseUnitInput('6-9', running))).toEqual(['b6', 'b7', 'b8', 'c9'])
  })

  it('her konuda 1den başlayan kitapta konu yazılır; Türkçe harf ve büyüklük fark etmez', () => {
    expect(ids(parseUnitInput('Eşkenar 1-5', perTopic))).toEqual(['c1', 'c2', 'c3', 'c4', 'c5'])
    expect(ids(parseUnitInput('ikizkenar 2', perTopic))).toEqual(['b2'])
    expect(ids(parseUnitInput('IKIZKENAR 2', perTopic))).toEqual(['b2'])
  })

  it('konu adı sonraki aralıklarda sürer', () => {
    expect(ids(parseUnitInput('ikizkenar 1-2, 4, eşkenar 1', perTopic))).toEqual(['b1', 'b2', 'b4', 'c1'])
  })

  it('konu belirsizse sorar; seçilen konu uygulanır', () => {
    const r = parseUnitInput('1-3', perTopic)
    expect(r.kind).toBe('ask')
    if (r.kind !== 'ask') return
    expect(r.options.map(o => o.label)).toEqual(['Temel Kavramlar ve Doğruda Açılar', 'İkizkenar Üçgen', 'Eşkenar Üçgen'])
    expect(ids(parseUnitInput('1-3', perTopic, r.options[1].sectionId))).toEqual(['b1', 'b2', 'b3'])
  })

  it('iki konuya uyan ad da sorulur', () => {
    const r = parseUnitInput('üçgen 1', perTopic)
    expect(r.kind === 'ask' && r.options.map(o => o.sectionId)).toEqual(['b', 'c'])
  })

  it('yalnız konu adı bölümün tamamıdır', () => {
    expect(ids(parseUnitInput('B1', parkur()))).toHaveLength(25)
  })

  it('kitapta olmayan ve anlaşılmayan yazı açıkça söylenir', () => {
    expect(parseUnitInput('400-410', parkur())).toEqual({ kind: 'error', message: 'Bu kitapta 400-410 yok.' })
    expect(parseUnitInput('abc 3', perTopic)).toEqual({ kind: 'error', message: '“abc” adlı konu bulunamadı.' })
    expect(parseUnitInput('20-10', parkur()).kind).toBe('error')
    expect(parseUnitInput('  ', parkur())).toEqual({ kind: 'empty' })
  })
})

describe('describeSelection: haritadan seçilen kutuya yazılır ve geri okunur', () => {
  it('bölüm arası boş sayfa aralığı bölmez', () => {
    const book = parkur()
    const r = parseUnitInput('129-165, 170', book)
    expect(describeSelection(book, new Set(r.kind === 'ok' ? r.unitIds : []))).toBe('129-165, 170')
  })

  it('her konuda baştan başlayan kitapta konu adıyla', () => {
    const text = describeSelection(perTopic, new Set(['b1', 'b2', 'b4', 'c1']))
    expect(text).toBe('İkizkenar Üçgen 1-2, 4, Eşkenar Üçgen 1')
    expect(ids(parseUnitInput(text, perTopic))).toEqual(['b1', 'b2', 'b4', 'c1'])
  })

  it('virgüllü konu adı da geri okunur', () => {
    const book = mapBook([mapSection('a', 'Kümeler, Kartezyen Çarpım', tests('a', 1, 4)), mapSection('b', 'Kümeler', tests('b', 1, 4))], { trackingMode: 'test' })
    expect(ids(parseUnitInput(describeSelection(book, new Set(['a1', 'a2'])), book))).toEqual(['a1', 'a2'])
    expect(ids(parseUnitInput(describeSelection(book, new Set(['b3'])), book))).toEqual(['b3'])
  })
})

describe('sectionShortLabel', () => {
  it.each([
    ['T1 |B1· Ge.Şek. Dik Üçgende Trigonometri', 'T1 B1'],
    ['T3 | B5 · Sayılar (OBEB-OKEK)', 'T3 B5'],
    ['T2 |B4: İstatistik', 'T2 B4'],
    ['Eşkenar Üçgen', null],
  ])('%s', (title, label) => expect(sectionShortLabel(title)).toBe(label))
})
