import { describe, expect, it } from 'vitest'
import { buildCurriculumTable, type CurriculumTableSection } from '../src/exam-curriculum-table'

// Müfredat Mantığı örneği: 10. sınıf Mat · 1. Tema. Doğa'nın OYSS'inde
// MAT.10.1.2 ve MAT.10.1.3 ayrı puanlanıyor (30 ve 20).
const T1 = { id: 't1', ord: 1, name: 'Geometrik Şekiller', hours: 36 }
const outcomes = [1, 2, 3, 4].map(n => ({ id: `o${n}`, themeId: 't1', code: `MAT.10.1.${n}`, text: null, ord: n }))
const units = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`)
const sec = (id: string, outcomeId: string | null, unitIds: string[]): CurriculumTableSection => ({
  id, bookTitle: 'Parkur', title: id, pageStart: null, pageEnd: null, unitLabel: 'sayfa', unitIds,
  node: { themeId: 't1', outcomeId },
})
const sections = [
  sec('yardimci', 'o2', units('y', 10)),
  sec('alan', 'o3', units('a', 6)),
  sec('trig', 'o4', units('t', 6)),
  sec('karma', null, units('k', 4)),
]
const assignments = [...units('y', 8), ...units('a', 2), 'k1'].map(u => ({ unitId: u, batchId: 'b1', date: '2026-10-20' }))
const completions = [...units('y', 5), 'a1'].map(u => ({ unitId: u, date: '2026-10-25' }))
const base = { examDate: '2026-11-05', themes: [T1], outcomes, sections, assignments, completions }

describe('müfredat sonuç tablosu', () => {
  it('rapor varsa çıktı düzeyi: her çıktı kendi puanıyla', () => {
    const t = buildCurriculumTable({
      ...base,
      questions: [
        { outcomeId: 'o2', maxPoints: 15, points: 9 },
        { outcomeId: 'o2', maxPoints: 15, points: 6 },
        { outcomeId: 'o3', maxPoints: 20, points: 8 },
        { outcomeId: null, maxPoints: 50, points: 33 },
      ],
    })
    expect(t.level).toBe('outcome')
    const [o1, o2, o3, o4] = t.themes[0].outcomes
    expect(o2).toMatchObject({ code: 'MAT.10.1.2', bookUnits: 10, assigned: 8, completed: 5, exam: { got: 15, max: 30 } })
    expect(o3).toMatchObject({ code: 'MAT.10.1.3', bookUnits: 6, assigned: 2, completed: 1, exam: { got: 8, max: 20 } })
    expect(o1.exam).toBeNull()
    expect(o4.exam).toBeNull()
    expect(t.unmatched).toEqual({ got: 33, max: 50 })
    expect(t.total.exam).toEqual({ got: 56, max: 100 })
  })

  it('rapor yoksa tema düzeyi: çıktı satırlarında sınav yok, puan toplamda', () => {
    const t = buildCurriculumTable({ ...base, questions: [] })
    expect(t.level).toBe('theme')
    expect(t.themes[0].outcomes.every(o => o.exam === null)).toBe(true)
    expect(t.themes[0].exam).toBeNull()
    expect(t.unmatched).toBeNull()
  })

  it('tema artığı sayfalar yalnız temada; toplam birimi bir kez sayar', () => {
    const t = buildCurriculumTable({ ...base, questions: [] })
    const theme = t.themes[0]
    expect(theme.themeSections.map(s => s.id)).toEqual(['karma'])
    expect(theme.bookUnits).toBe(26)
    expect(theme.outcomes.reduce((s, o) => s + o.bookUnits, 0)).toBe(22)
    expect(t.total).toMatchObject({ bookUnits: 26, assigned: 11, completed: 6 })
  })

  it('tema geneli kendi sayılarıyla; kitap bazında toplam; ayrılmış aralık işaretli', () => {
    const t = buildCurriculumTable({
      ...base,
      sections: [...sections.slice(0, 2), { ...sec('trig', 'o4', units('t', 6)), bookTitle: 'Kondisyon', flagged: true }, sections[3]],
      questions: [],
    })
    const theme = t.themes[0]
    expect(theme.general).toMatchObject({ bookUnits: 4, assigned: 1, completed: 0 })
    expect(theme.bookTotals).toEqual([{ bookTitle: 'Parkur', units: 20 }, { bookTitle: 'Kondisyon', units: 6 }])
    expect(theme.outcomes[3].sections[0].flagged).toBe(true)
    expect(theme.outcomes[1].sections[0].flagged).toBe(false)
  })

  it('sınav temasına girmeyen bölüm sayılmaz', () => {
    const t = buildCurriculumTable({ ...base, sections: [...sections, { ...sec('baska', null, ['x1']), node: { themeId: 't2', outcomeId: null } }], questions: [] })
    expect(t.total.bookUnits).toBe(26)
  })
})
