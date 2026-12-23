import { describe, expect, it } from 'vitest'
import { brandColors, colors, subjectColors, type, type BrandPalette, type Palette, type Scheme } from '../src/design-tokens'
import { SUBJECTS } from '../src/book-taxonomy'
import { subjectTone } from '../src/subject-tone'

// MARKA RENKLERİ (web-ux-plan §8, mobil-ux-plan §4.1): web ve mobil aynı
// kaynaktan okur. Metin çiftleri WCAG AA (≥ 4,5), iz ve onay işareti gibi
// anlam taşıyan çizimler ≥ 3 olmalı.

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

const schemes: Scheme[] = ['light', 'dark']
const both = (s: Scheme): Palette & BrandPalette => ({ ...colors[s], ...brandColors[s] })

describe('marka renkleri', () => {
  it('iki temada aynı adlar, hepsi #RRGGBB', () => {
    expect(Object.keys(brandColors.dark)).toEqual(Object.keys(brandColors.light))
    for (const s of schemes) for (const v of Object.values(brandColors[s])) expect(v).toMatch(/^#[0-9A-F]{6}$/)
  })

  const TEXT: [keyof (Palette & BrandPalette), (keyof (Palette & BrandPalette))[]][] = [
    ['canvasWarm', ['foreground', 'mutedForeground', 'primary', 'destructive', 'successForeground', 'warningForeground', 'infoForeground']],
    ['cardWarm', ['foreground', 'mutedForeground', 'primary', 'destructive', 'successForeground', 'warningForeground', 'infoForeground']],
    ['mutedWarm', ['foreground', 'mutedForeground', 'primary']],
    ['brandSurface', ['foreground', 'brandSurfaceForeground', 'successForeground', 'warningForeground', 'destructiveForeground']],
    ['celebrate', ['celebrateForeground']],
  ]
  it.each(schemes.flatMap(s => TEXT.map(([bg, fgs]) => [s, bg, fgs] as const)))('%s temada %s üstündeki metin AA', (s, bg, fgs) => {
    const p = both(s)
    for (const fg of fgs) expect(contrast(p[fg], p[bg]), fg).toBeGreaterThanOrEqual(4.5)
  })

  it.each(schemes)('%s temada iz ve onay işareti seçilir (≥ 3)', s => {
    const p = both(s)
    for (const bg of ['canvasWarm', 'cardWarm', 'card', 'background'] as const) expect(contrast(p.trail, p[bg]), bg).toBeGreaterThanOrEqual(3)
    expect(contrast(p.trailCheck, p.trail)).toBeGreaterThanOrEqual(3)
  })

  it('koyu temada kart sıcak zeminden ayrılır', () => {
    expect(luminance(brandColors.dark.cardWarm)).toBeGreaterThan(luminance(brandColors.dark.canvasWarm))
  })
})

describe('ders renkleri', () => {
  it('8 ton ve bir nötr; iki temada aynı adlar', () => {
    expect(Object.keys(subjectColors.light)).toHaveLength(9)
    expect(Object.keys(subjectColors.dark)).toEqual(Object.keys(subjectColors.light))
  })

  it('listedeki her dersin tonu var, yalnız "Diğer" nötr', () => {
    expect(SUBJECTS.filter(s => subjectTone(s) === 'neutral')).toEqual(['Diğer'])
  })

  it('birlikte en sık verilen dersler farklı tonda', () => {
    const core = ['Türkçe', 'Matematik', 'Geometri', 'Fizik', 'Kimya', 'Biyoloji', 'Tarih', 'Coğrafya']
    expect(new Set(core.map(subjectTone)).size).toBe(core.length)
  })

  it.each([
    ['TYT Matematik', 'Matematik'],
    ['AYT MATEMATİK', 'Matematik'],
    ['Türk Dili ve Edebiyatı', 'Edebiyat'],
    ['T.C. İnkılap Tarihi', 'Tarih'],
    ['Din Kültürü ve Ahlak Bilgisi', 'Din Kültürü'],
    ['Fen Bilimleri', 'Biyoloji'],
  ])('serbest yazılmış ad: %s', (name, subject) => {
    expect(subjectTone(name)).toBe(subjectTone(subject))
  })

  it.each([null, undefined, '', 'Kodlama'])('bilinmeyen ders nötr: %s', name => {
    expect(subjectTone(name)).toBe('neutral')
  })
})

describe('yazı ölçeği', () => {
  it('başlıklar Bricolage Grotesque, metin Inter', () => {
    for (const v of ['hero', 'heading', 'title'] as const) expect(type[v].fontFamily).toBe('Bricolage Grotesque')
    for (const v of ['body', 'small', 'caption', 'tab'] as const) expect(type[v].fontFamily).toBe('Inter')
  })
  it('plandaki ölçüler (mobil-ux-plan §4.2)', () => {
    const size = (v: keyof typeof type) => `${type[v].fontSize}/${type[v].lineHeight}`
    expect([size('hero'), size('heading'), size('title'), size('body'), size('small'), size('caption')]).toEqual(['40/46', '28/32', '18/24', '16/24', '14/20', '13/18'])
    expect(type.tab.fontSize).toBe(11)
  })
  // iOS satırın üstüne taşan kısmı keser. Bricolage Grotesque'te "İ"nin noktası
  // taban çizgisinden 0,878 em yukarıda, satır altı payı 0,27 em.
  it.each(['hero', 'heading', 'title'] as const)('%s: büyük "İ"nin noktası satıra sığar', v => {
    const { fontSize, lineHeight } = type[v]
    expect(lineHeight - 0.27 * fontSize).toBeGreaterThanOrEqual(0.878 * fontSize - 0.5)
  })
})
