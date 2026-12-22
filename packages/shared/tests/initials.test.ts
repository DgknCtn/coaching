import { describe, expect, it } from 'vitest'
import { initials } from '../src/initials'

describe('initials', () => {
  it('ad ile son soyadın baş harfini alır, ortadaki adı atlar', () => {
    expect(initials('Elif Kaya')).toBe('EK')
    expect(initials('Elif Su Kaya')).toBe('EK')
  })
  it('Türkçe büyük harfe çevirir', () => {
    expect(initials('ismail şahin')).toBe('İŞ')
  })
  it('tek adda tek harf, boş adda soru işareti verir', () => {
    expect(initials('  ayşe ')).toBe('A')
    expect(initials('   ')).toBe('?')
  })
})
