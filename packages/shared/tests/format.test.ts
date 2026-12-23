import { describe, expect, it } from 'vitest'
import { formatKurus, formatKurusShort, formatMoney, formatPercent } from '../src/format'

describe('yüzde', () => {
  it('işaret sayının önünde', () => {
    expect(formatPercent(66)).toBe('%66')
    expect(formatPercent(0)).toBe('%0')
    expect(formatPercent(100)).toBe('%100')
  })
  it('ondalık ayracı virgül, en çok bir hane', () => {
    expect(formatPercent(33.3)).toBe('%33,3')
    expect(formatPercent(12.5)).toBe('%12,5')
    expect(formatPercent((2 / 3) * 100)).toBe('%66,7')
  })
  it('eksi işareti yüzdeden önce', () => {
    expect(formatPercent(-5)).toBe('-%5')
  })
})

describe('tutar', () => {
  it('₺ sayıdan ayrılıp alt satıra düşmez', () => {
    expect(formatKurus(50_000)).toBe('500,00\u00a0₺')
    expect(formatKurusShort(3_510_000)).toBe('35.100\u00a0₺')
  })
  it('tam lira kuruşsuz, kuruşlu tutar kuruşuyla yazılır', () => {
    expect(formatMoney(2_800_000)).toBe('28.000\u00a0₺')
    expect(formatMoney(2_800_050)).toBe('28.000,50\u00a0₺')
    expect(formatMoney(0)).toBe('0\u00a0₺')
  })
})
