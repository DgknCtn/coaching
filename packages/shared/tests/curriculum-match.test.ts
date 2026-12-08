import { describe, expect, it } from 'vitest'
import { suggestNodeForSection, themeOrdinalInTitle } from '../src/curriculum-match'

const themes = [
  { id: 't1', ord: 1, name: 'Geometrik Şekiller', outcomes: [{ id: 'o11', themeId: 't1', code: 'MAT.10.1.1', text: 'Dik üçgende trigonometrik oranlara ilişkin çıkarım yapabilme' }] },
  { id: 't4', ord: 4, name: 'Nicelikler ve Değişimler', outcomes: [{ id: 'o41', themeId: 't4', code: 'MAT.10.4.1', text: null }] },
]

describe('bölüm adından müfredat önerisi', () => {
  it('tema numarası okunur', () => {
    expect(themeOrdinalInTitle('T1 |B1· Ge.Şek. Dik Üçgende Trigonometri')).toBe(1)
    expect(themeOrdinalInTitle('Tema 3 – Sayılar')).toBe(3)
    expect(themeOrdinalInTitle('2. Tema: İstatistik')).toBe(2)
    expect(themeOrdinalInTitle('Test 12')).toBeNull()
    expect(themeOrdinalInTitle('Trigonometri')).toBeNull()
  })
  it('tema numarası + çıktı metni → çıktı; yalnız numara → tema', () => {
    expect(suggestNodeForSection('T1 |B1· Ge.Şek. Dik Üçgende Trigonometrik Oranlar', themes)).toEqual({ themeId: 't1', outcomeId: 'o11' })
    expect(suggestNodeForSection('T4 |B7· Nicelikler ve D. (Karesel Fonksiyon)', themes)).toEqual({ themeId: 't4', outcomeId: null })
  })
  it('adda çıktı kodu varsa o çıktı', () => {
    expect(suggestNodeForSection('MAT.10.4.1 Karesel fonksiyonlar', themes)).toEqual({ themeId: 't4', outcomeId: 'o41' })
  })
  it('katalogda olmayan tema numarası öneri üretmez', () => {
    expect(suggestNodeForSection('T9 · Bilinmeyen', themes)).toBeNull()
  })
})
