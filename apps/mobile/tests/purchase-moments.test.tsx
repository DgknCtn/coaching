import type { PurchaseState } from '@iz/shared/license-packages'
import { limitReached, trialEnding } from '@/features/purchase/moments'
import { canBuy } from '@/features/purchase/queries'

jest.mock('@/lib/supabase', () => ({ supabase: {} }))
jest.mock('@/teacher/use-teacher', () => ({ useTeacher: () => null }))

const NOW = Date.parse('2027-01-10T12:00:00Z')
const s = (over: Partial<PurchaseState> = {}): PurchaseState => ({
  plan: 'trial', studentLimit: 3, activeStudents: 1, trialEndsAt: '2027-01-17T12:00:00Z', licenseEndsAt: null, partnerDiscount: null, store: null, ...over,
})

test('deneme kartı 5. günden bitişe kadar', () => {
  expect(trialEnding(s(), NOW)).toBe(false)
  expect(trialEnding(s({ trialEndsAt: '2027-01-13T12:00:00Z' }), NOW)).toBe(true)
  expect(trialEnding(s({ trialEndsAt: '2027-01-10T11:00:00Z' }), NOW)).toBe(false)
  expect(trialEnding(s({ plan: 'licensed', trialEndsAt: '2027-01-13T12:00:00Z' }), NOW)).toBe(false)
  expect(trialEnding(null, NOW)).toBe(false)
})

test('sınır dolunca, yalnız satın alınabiliyorsa', () => {
  expect(limitReached(s({ activeStudents: 2 }))).toBe(false)
  expect(limitReached(s({ activeStudents: 3 }))).toBe(true)
  expect(limitReached(s({ studentLimit: null, activeStudents: 50 }))).toBe(false)
  expect(limitReached(s({ plan: 'licensed', activeStudents: 3, licenseEndsAt: '2099-01-01T00:00:00Z' }))).toBe(false)
})

test('süren web planında satış yok, bitince var', () => {
  expect(canBuy(s({ plan: 'licensed', licenseEndsAt: '2027-06-01T00:00:00Z' }), NOW)).toBe(false)
  expect(canBuy(s({ plan: 'licensed', licenseEndsAt: '2027-01-01T00:00:00Z' }), NOW)).toBe(true)
  expect(canBuy(s({ plan: 'licensed', licenseEndsAt: null }), NOW)).toBe(false)
  expect(canBuy(s({ plan: 'institution' }), NOW)).toBe(false)
})
