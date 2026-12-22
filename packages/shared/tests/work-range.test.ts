import { describe, expect, it } from 'vitest'
import { describeUnits, rangeText } from '../src/work-range'

// "Sinir Sistemi, sayfa 4–27": onay satırı, öğrencinin ödev kartı ve veli
// ekranı aynı işi aynı sözle anlatır (web-ux-plan C4, O2).

const pages = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
const units = (sectionTitle: string | null, nums: (number | null)[]) => nums.map(orderIndex => ({ sectionTitle, orderIndex }))

describe('rangeText', () => {
  it.each<[string, number[], string]>([
    ['sayfa 2–10', pages(2, 10), 'page'],
    ['sayfa 42', [42], 'page'],
    ['test 1–4, 7', [7, 1, 2, 3, 4], 'test'],
    ['deneme 3–5', [3, 4, 5], 'trial'],
    ['', [], 'page'],
  ])('%s', (expected, nums, mode) => {
    expect(rangeText(nums, mode)).toBe(expected)
  })

  it('dağınık numaralar satırı doldurmaz', () => {
    expect(rangeText([1, 3, 5, 7, 9, 11], 'page')).toBe('sayfa 1, 3, 5, 7 …')
  })
})

describe('describeUnits', () => {
  it('tek bölüm: bölüm adı ve aralık', () => {
    expect(describeUnits(units('Sinir Sistemi', pages(4, 27)), 'page')).toBe('Sinir Sistemi, sayfa 4–27')
  })

  it('test numarası her bölümde baştan başlar; bölümler ayrı yazılır', () => {
    expect(describeUnits([...units('Türev', [1, 2, 3, 4]), ...units('Limit', [2])], 'test')).toBe('Türev, test 1–4 · Limit, test 2')
  })

  it('ikiden çok bölüm sayıyla özetlenir', () => {
    const all = [...units('Türev', [1]), ...units('Limit', [2]), ...units('İntegral', [3]), ...units('Diziler', [4])]
    expect(describeUnits(all, 'test')).toBe('Türev, test 1 · Limit, test 2 · 2 bölüm daha')
  })

  it('numarası ya da bölümü olmayan çalışma uydurulmaz', () => {
    expect(describeUnits(units('Karma', [null]), 'test')).toBe('Karma')
    expect(describeUnits(units(null, pages(4, 6)), 'page')).toBe('sayfa 4–6')
    expect(describeUnits(units(null, [null]), 'page')).toBe('Çalışma')
  })
})
