import { describe, expect, it } from 'vitest'
import { nextUnit, type BookMapBook } from '../src/book-map'

const book = (...states: string[][]) =>
  ({
    sections: states.map((s, i) => ({
      id: `s${i}`,
      title: `Bölüm ${i + 1}`,
      tests: s.map((state, k) => ({ id: `${i}-${k}`, orderIndex: k, pageStart: null, state })),
    })),
  }) as unknown as BookMapBook

describe('nextUnit — kitapta kaldığı yer', () => {
  it('en son dokunulan birimden sonraki ilk verilmemiş birim', () => {
    // Atlanan ilk bölüm "kaldığı yer" değildir: öğrenci ikinci bölümde.
    expect(nextUnit(book(['not_assigned', 'not_assigned'], ['completed', 'assigned', 'not_assigned']))).toEqual({ sectionTitle: 'Bölüm 2', number: 3 })
  })
  it('hiç başlanmadıysa kitabın başı', () => {
    expect(nextUnit(book(['no_test', 'not_assigned']))).toEqual({ sectionTitle: 'Bölüm 1', number: 2 })
  })
  it('sona gelindiyse atlanan ilk birim', () => {
    expect(nextUnit(book(['not_assigned'], ['completed']))).toEqual({ sectionTitle: 'Bölüm 1', number: 1 })
  })
  it('sayfa kitabında sayfa numarasını söyler', () => {
    const b = book(['completed', 'not_assigned'])
    b.sections[0].tests[1].pageStart = 47
    expect(nextUnit(b)?.number).toBe(47)
  })
  it('verilecek birim kalmadıysa null', () => {
    expect(nextUnit(book(['completed', 'assigned']))).toBeNull()
  })
})
