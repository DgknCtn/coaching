import { describe, expect, it } from 'vitest'
import { versionAtLeast } from '../src/version'

describe('versionAtLeast', () => {
  it.each([
    ['1.0.0', '1.0.0', true],
    ['1.2.10', '1.2.9', true],
    ['1.2.9', '1.2.10', false],
    ['2.0', '1.9.9', true],
    ['0.1.0', '0.2.0', false],
    ['1.0', '1.0.0', true],
  ])('%s ≥ %s → %s', (v, min, expected) => {
    expect(versionAtLeast(v, min)).toBe(expected)
  })
})
