import { describe, expect, it } from 'vitest'
import { computeBookCoverage, effectiveNode } from '../src/curriculum-coverage'
import { matchOutcome, suggestNodeForSection } from '../src/curriculum-match'

const T1 = 't1'
const sections = [
  { id: 'trig', parentId: null },
  { id: 'trig-a', parentId: 'trig' },
  { id: 'trig-b', parentId: 'trig' },
  { id: 'karma', parentId: null },
  { id: 'bos', parentId: null },
]
const unit = (id: string, sectionId: string, page: number) => ({ id, sectionId, pageStart: page })

describe('müfredat kapsaması', () => {
  it('alt bölüm kendi bağını, yoksa üst bölümünkini alır', () => {
    const map = new Map([
      ['trig', { themeId: T1, outcomeId: null }],
      ['trig-b', { themeId: T1, outcomeId: 'o4' }],
    ])
    const byId = new Map(sections.map(s => [s.id, s]))
    expect(effectiveNode('trig-b', byId, map)).toEqual({ themeId: T1, outcomeId: 'o4' })
    expect(effectiveNode('trig-a', byId, map)).toEqual({ themeId: T1, outcomeId: null })
    expect(effectiveNode('bos', byId, map)).toBeNull()
  })

  it('çıktı, yalnız tema ve eşlenmemiş sayfalar ayrı sayılır', () => {
    const c = computeBookCoverage({
      sections,
      units: [
        unit('u1', 'trig-a', 22), unit('u2', 'trig-b', 23), unit('u3', 'trig-b', 24),
        unit('u4', 'karma', 30), unit('u5', 'bos', 45), unit('u6', 'bos', 46), unit('u7', 'bos', 101),
      ],
      mappings: new Map([
        ['trig', { themeId: T1, outcomeId: null }],
        ['trig-b', { themeId: T1, outcomeId: 'o4' }],
        ['karma', { themeId: T1, outcomeId: null }],
      ]),
    })
    expect(c).toMatchObject({ totalUnits: 7, outcomeUnits: 2, themeOnlyUnits: 2, unmappedUnits: 3, percent: 57 })
    expect(c.unmappedPages).toBe('45-46, 101')
  })

  it('birimsiz kitapta yüzde yok', () => {
    expect(computeBookCoverage({ sections: [], units: [], mappings: new Map() }).percent).toBeNull()
  })
})

const outcomes = [
  { id: 'o2', themeId: T1, code: 'MAT.10.1.2', text: 'Üçgenin yardımcı elemanlarının özellikleri ile ilgili çıkarım yapabilme' },
  { id: 'o3', themeId: T1, code: 'MAT.10.1.3', text: 'Üçgenin alanı ile ilgili problem çözebilme' },
  { id: 'o4', themeId: T1, code: 'MAT.10.1.4', text: null },
]

describe('müfredat eşleme önerisi', () => {
  it('önce kod, sonra metin; metni olmayan çıktı yalnız kodla bulunur', () => {
    expect(matchOutcome('MAT.10.1.4 Dik üçgende trigonometri', outcomes)).toEqual({ outcome: outcomes[2], by: 'code' })
    expect(matchOutcome('Üçgenin Yardımcı Elemanlarının Özellikleri ile İlgili Çıkarım Yapabilme', outcomes)).toEqual({ outcome: outcomes[0], by: 'text' })
    expect(matchOutcome('Olasılık hesaplayabilme', outcomes)).toBeNull()
  })

  it('bölüm adından çıktı, olmazsa tema önerilir', () => {
    const themes = [{ id: T1, name: 'Geometrik Şekiller', outcomes }]
    expect(suggestNodeForSection('Üçgenin Alanı', themes)).toEqual({ themeId: T1, outcomeId: 'o3' })
    expect(suggestNodeForSection('Geometrik Şekiller Karma Test', themes)).toEqual({ themeId: T1, outcomeId: null })
    expect(suggestNodeForSection('Polinomlar', themes)).toBeNull()
  })
})
