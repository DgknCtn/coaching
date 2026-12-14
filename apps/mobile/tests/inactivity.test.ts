import { appliesTo, isInactive } from '@/lib/inactivity'

// K-04: öğrenci ve veli 30 gün açmazsa oturum kapanır; öğretmen etkilenmez.
const DAY = 24 * 60 * 60 * 1000
const now = Date.UTC(2026, 11, 14)

test('30 gün sınırı: 29 ve tam 30 gün açık kalır, 31 gün kapanır', () => {
  expect(isInactive(now - 29 * DAY, now)).toBe(false)
  expect(isInactive(now - 30 * DAY, now)).toBe(false)
  expect(isInactive(now - 31 * DAY, now)).toBe(true)
})

test('damga yoksa (ilk açılış) kapanmaz', () => {
  expect(isInactive(null, now)).toBe(false)
  expect(isInactive(Number.NaN, now)).toBe(false)
})

test('kural yalnız öğrenci ve veli panelinde', () => {
  expect(appliesTo('student')).toBe(true)
  expect(appliesTo('parent')).toBe(true)
  expect(appliesTo('teacher')).toBe(false)
  expect(appliesTo(null)).toBe(false)
})
