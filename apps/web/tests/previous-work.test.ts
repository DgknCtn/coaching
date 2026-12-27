import { describe, expect, it } from 'vitest'
import { markSection, previousWorkUnits, sectionMark, withPreviousWork } from '@/lib/previous-work'
import { resolvePlanScope } from '@/lib/plan-scope'
import { parseUnitInput } from '@/lib/unit-input'
import { parkur } from './helpers/parkur'

const book = parkur()
const section = (t: string) => book.sections.find(s => s.title === t)!
const typed = (text: string) => {
  const r = parseUnitInput(text, book)
  if (r.kind !== 'ok') throw new Error(r.kind)
  return new Set(r.unitIds)
}

describe('Bu kitapta daha önce yapılan var mı?', () => {
  it('B1 bitti, B2 45e kadar, B4 bitti: 58 önceden, 312 kaldı', () => {
    let done = markSection(new Set(), section('B1'), { kind: 'done' }, 'page')
    done = markSection(done, section('B2'), { kind: 'half', upTo: 45 }, 'page')
    done = markSection(done, section('B4'), { kind: 'done' }, 'page')
    expect(done.size).toBe(58)
    const scope = resolvePlanScope(withPreviousWork(book, done))
    expect([scope.previousUnits, scope.totalUnits - scope.completedUnits]).toEqual([58, 312])
  })

  it('üst kutuya yazım listeyi işaretler: 2-26, 28-45, 98-112', () => {
    const done = typed('2-26, 28-45, 98-112')
    expect(done.size).toBe(58)
    expect(sectionMark(section('B1'), done, 'page')).toEqual({ kind: 'done', upTo: null })
    expect(sectionMark(section('B2'), done, 'page')).toEqual({ kind: 'half', upTo: 45 })
    expect(sectionMark(section('B3'), done, 'page')).toEqual({ kind: 'none', upTo: null })
    expect(sectionMark(section('B4'), done, 'page')).toEqual({ kind: 'done', upTo: null })
  })

  it('baştan başlamayan parça kaybolmaz: Yarım, "kadar" boş', () => {
    const done = typed('70-82')
    expect(sectionMark(section('B3'), done, 'page')).toEqual({ kind: 'half', upTo: null })
    expect(done.size).toBe(13)
  })

  it('Yok, bölümün işaretini kaldırır; diğer bölümlere dokunmaz', () => {
    const done = markSection(typed('2-26, 28-45'), section('B1'), { kind: 'none' }, 'page')
    expect(done.size).toBe(18)
  })

  it('ödevle yapılmış sayfa önceden yapılmışa çevrilmez; daha önce kaydedilen listede gelir', () => {
    const mixed = withPreviousWork(parkur(p => (p > 5 && p <= 10 ? 'completed' : 'not_assigned')), typed('2-5'))
    expect(previousWorkUnits(mixed).size).toBe(4)
    const done = markSection(previousWorkUnits(mixed), mixed.sections[0], { kind: 'done' }, 'page')
    expect(done.size).toBe(25 - 5)
  })
})
