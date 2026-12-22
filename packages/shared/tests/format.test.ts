import { describe, expect, it } from 'vitest'
import { formatPercent } from '../src/format'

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
