import { describe, expect, it } from 'vitest'
import { focusMinutes, formatFocusMinutes } from '../src/focus'

describe('odak zamanlayıcısı', () => {
  it('dakikaya yuvarlar; 1 dakikanın altı ve 180 üstü', () => {
    expect(focusMinutes(0, 59_000)).toBe(0)
    expect(focusMinutes(0, 25 * 60_000 + 30_000)).toBe(25)
    expect(focusMinutes(0, 300 * 60_000)).toBe(180)
  })
  it('okunur süre', () => {
    expect(formatFocusMinutes(40)).toBe('40 dk')
    expect(formatFocusMinutes(60)).toBe('1 sa')
    expect(formatFocusMinutes(75)).toBe('1 sa 15 dk')
  })
})
