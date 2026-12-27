import { describe, expect, it } from 'vitest'
import { calculatePlanPace, calculatePlanTempo } from '@/lib/plan-pace'
import { resolvePlanScope, targetWithSection } from '@/lib/plan-scope'
import { nextUnit } from '@/lib/book-map'
import { mapBook, mapSection, mapTest, parkur, withoutSections } from './helpers/parkur'

const PLAN = { startDate: '2026-09-21', targetEndDate: '2027-05-31', trackingMode: 'page' as const }

describe('Revize 4.0 parça 1: tempo', () => {
  it('başlangıç temposu ham haftayla: 370 sayfa → 10,3', () => {
    expect(calculatePlanTempo({ ...PLAN, totalUnits: 370, completedUnits: 0, today: new Date('2026-09-21T09:00:00+03:00') }).initialPacePerWeek).toBe(10.3)
  })

  it.each(['00:30', '12:00', '23:30'])('27.12.2026 saat %s: 238 kalmışken güncel tempo 10,7', saat => {
    const t = calculatePlanTempo({ ...PLAN, totalUnits: 370, completedUnits: 132, today: new Date(`2026-12-27T${saat}:00+03:00`) })
    expect(t.requiredPacePerWeek).toBe(10.7)
    expect(t.remainingWeeks).toBe(22)
  })

  it('önceden yapılan 175 sayfa: başlangıç 5; ilk gün ne ileride ne geride', () => {
    const input = {
      startDate: '2026-09-21', targetEndDate: '2027-05-24', trackingMode: 'page' as const,
      totalUnits: 350, completedUnits: 175, previouslyCompleted: 175, today: new Date('2026-09-21T10:00:00+03:00'),
    }
    expect(calculatePlanTempo(input).initialPacePerWeek).toBe(5)
    expect(calculatePlanPace(input).phraseKey).toBe('on_track')
    expect(calculatePlanTempo(input).completionPercentage).toBe(50)
  })

  it('son haftada kalan işten büyük tempo yazmaz', () => {
    const t = calculatePlanTempo({ ...PLAN, totalUnits: 370, completedUnits: 360, today: new Date('2027-05-29T10:00:00+03:00') })
    expect(t.requiredPacePerWeek).toBe(10)
  })
})

describe('Revize 4.0 parça 1: plan kapsamı', () => {
  it('B5 plan dışı: 329 sayfa kaldı', () => {
    const s = resolvePlanScope(parkur(undefined, { target: withoutSections('B5') }))
    expect(s.totalUnits - s.completedUnits).toBe(329)
  })

  it('önceden yapılan kapsamda ayrı sayılır, yüzdeye girer', () => {
    const book = parkur(p => (p <= 26 ? 'completed' : 'not_assigned'))
    for (const t of book.sections[0].tests) t.previouslyDone = true
    const s = resolvePlanScope(book)
    expect([s.completedUnits, s.previousUnits]).toEqual([25, 25])
  })

  it('B1 plan dışı: sırada B2', () => {
    const book = parkur(p => (p <= 10 ? 'completed' : 'not_assigned'), { target: withoutSections('B1') })
    expect(nextUnit(book)).toEqual({ sectionTitle: 'B2', number: 28 })
  })

  it('numarası devam eden kitapta basılı numara: 2-4 onay bekliyor, sırada 5', () => {
    const book = mapBook(
      [mapSection('s', 'Dik Üçgende Trigonometri', [2, 3, 4, 5].map(n => mapTest(`t${n}`, n, n < 5 ? 'pending_approval' : 'not_assigned')), { testStart: 2, testEnd: 5 })],
      { trackingMode: 'test' }
    )
    expect(nextUnit(book)?.number).toBe(5)
  })
})

describe('Plan dışı bırak / Plana al', () => {
  it('tüm kitaptan bir bölüm çıkar, geri alınca yine tüm kitap', () => {
    const book = parkur()
    const out = targetWithSection(book, 'B5', false)!
    expect(out.scopeType).toBe('sections')
    expect(out.sectionIds).toEqual(withoutSections('B5').sectionIds)
    expect(targetWithSection({ ...book, target: withoutSections('B5') }, 'B5', true)).toMatchObject({ scopeType: 'whole_book', sectionIds: [] })
  })

  it('tarihleri korur', () => {
    expect(targetWithSection(parkur(), 'B5', false)).toMatchObject({ startDate: '2026-09-21', targetDate: '2027-05-31' })
  })

  it('seçili sayfa hedefinde yalnız o bölümün sayfalarını değiştirir', () => {
    const target = { ...withoutSections(), scopeType: 'units' as const, sectionIds: [], unitIds: ['p2', 'p3', 'p28'] }
    expect(targetWithSection(parkur(undefined, { target }), 'B1', false)).toMatchObject({ scopeType: 'units', unitIds: ['p28'] })
  })

  it('planda en az bir bölüm kalır', () => {
    const target = { ...withoutSections(), sectionIds: ['B1'] }
    expect(targetWithSection(parkur(undefined, { target }), 'B1', false)).toBeNull()
  })
})
