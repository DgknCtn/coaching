import { describe, expect, it } from 'vitest'
import { continueFrom, recentBooks } from '../src/homework-continue'

const section = (title: string, from: number, states: string) => ({ title, tests: [...states].map((s, i) => ({ id: `${title}${from + i}`, orderIndex: from + i, state: s === '.' ? 'not_assigned' : 'completed' })) })
const book = (...sections: ReturnType<typeof section>[]) => ({ trackingMode: 'page', sections })

describe('continueFrom', () => {
  it('son verilenden sonra, son ödev kadar; bölüm sınırını aşar', () => {
    expect(continueFrom(book(section('Hücre', 1, 'xx.'), section('Doku', 4, '....')), 3)).toEqual({ ids: ['Hücre3', 'Doku4', 'Doku5'], what: 'Hücre, sayfa 3 · Doku, sayfa 4–5' })
  })
  it('arada atlanan sayfa öneriye girmez', () => {
    expect(continueFrom(book(section('Hücre', 1, '.x..')), 2)?.ids).toEqual(['Hücre3', 'Hücre4'])
  })
  it('kitap hiç verilmediyse ya da bittiyse öneri yok', () => {
    expect(continueFrom(book(section('Hücre', 1, '...')), 2)).toBeNull()
    expect(continueFrom(book(section('Hücre', 1, 'xxx')), 2)).toBeNull()
  })
})

describe('recentBooks', () => {
  const row = (book_id: string | null, homework_batch_id: string) => ({ book_id, homework_batch_id })
  it('son verilen kitap önce, son ödevindeki çalışma sayısıyla', () => {
    expect(recentBooks([row('b', '3'), row('b', '3'), row(null, '3'), row('a', '2'), row('b', '1')])).toEqual([
      { bookId: 'b', lastCount: 2 },
      { bookId: 'a', lastCount: 1 },
    ])
  })
})
