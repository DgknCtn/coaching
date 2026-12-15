import { INACTIVITY_LIMIT_MS, isInactive, limitFor } from '@/lib/inactivity'

// K-04: öğrenci/veli 30 gün, öğretmen 14 gün, admin 12 saat.
const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR
const now = Date.UTC(2026, 11, 14)

test('öğrenci 30 gün sınırı: 29 ve tam 30 gün açık kalır, 31 gün kapanır', () => {
  const limit = limitFor('student')!
  expect(isInactive(now - 29 * DAY, now, limit)).toBe(false)
  expect(isInactive(now - 30 * DAY, now, limit)).toBe(false)
  expect(isInactive(now - 31 * DAY, now, limit)).toBe(true)
})

test('öğretmen 14 gün, admin 12 saat', () => {
  expect(isInactive(now - 14 * DAY, now, limitFor('teacher')!)).toBe(false)
  expect(isInactive(now - 15 * DAY, now, limitFor('teacher')!)).toBe(true)
  expect(isInactive(now - 11 * HOUR, now, limitFor('admin')!)).toBe(false)
  expect(isInactive(now - 13 * HOUR, now, limitFor('admin')!)).toBe(true)
})

test('damga yoksa (ilk açılış) kapanmaz', () => {
  expect(isInactive(null, now, DAY)).toBe(false)
  expect(isInactive(Number.NaN, now, DAY)).toBe(false)
})

test('süreler', () => {
  expect(limitFor('parent')).toBe(INACTIVITY_LIMIT_MS.student)
  expect(limitFor(null)).toBeNull()
  expect(limitFor('bilinmeyen')).toBeNull()
})
