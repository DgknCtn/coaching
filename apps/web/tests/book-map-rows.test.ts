import { describe, expect, it } from 'vitest'
import { mapRows, stripSegments } from '@/lib/book-map-rows'
import { mapBook, mapSection, mapTest, parkur } from './helpers/parkur'

const book = parkur(p => (p <= 112 || (p >= 129 && p <= 152) ? 'completed' : p === 153 ? 'overdue' : 'not_assigned'))
const section = (title: string) => book.sections.find(s => s.title === title)!

describe('sayfa şeridi', () => {
  it('B5: kalan, yapılan, süresi geçen, kalan', () => {
    expect(stripSegments(section('B5'), 'page').map(s => [s.state, s.label])).toEqual([
      ['not_assigned', '114-128'], ['completed', '129-152'], ['overdue', '153'], ['not_assigned', '154'],
    ])
  })

  it('seçim parçayı böler: 156-165 seçili, 166-170 değil', () => {
    const selected = new Set(Array.from({ length: 10 }, (_, i) => `p${156 + i}`))
    expect(stripSegments(section('B6'), 'page', selected).map(s => [s.selected, s.label])).toEqual([[true, '156-165'], [false, '166-170']])
  })
})

describe('biten bölümler katlanır', () => {
  it('ilk dört bölüm tek satır: 108 sayfa, 2-112', () => {
    const [first, ...rest] = mapRows(book)
    expect(first).toMatchObject({ kind: 'finished', done: 108, range: '2-112', label: 'B1 – B4' })
    expect(rest).toHaveLength(8)
  })

  it('tek biten bölüm katlanmaz', () => {
    const one = mapBook([mapSection('a', 'A', [mapTest('a1', 1, 'completed')]), mapSection('b', 'B', [mapTest('b1', 1, 'not_assigned')])])
    expect(mapRows(one).map(r => r.kind)).toEqual(['section', 'section'])
  })
})
