import { dayRange, isoToWall, normalizeTime, wallToIso } from '@/teacher/when'

test('saat biçimleri normalize edilir, geçersiz reddedilir', () => {
  expect(normalizeTime('9:05')).toBe('09:05')
  expect(normalizeTime('18.30')).toBe('18:30')
  expect(normalizeTime('0930')).toBe('09:30')
  expect(normalizeTime('24:00')).toBeNull()
  expect(normalizeTime('ak')).toBeNull()
})

test('İstanbul duvar saati ↔ an (UTC+3), cihaz saat diliminden bağımsız', () => {
  expect(wallToIso('2026-12-20', '18:30')).toBe('2026-12-20T15:30:00.000Z')
  expect(isoToWall('2026-12-20T21:30:00.000Z')).toEqual({ day: '2026-12-21', time: '00:30' })
  expect(wallToIso('2026-12-20', '25:00')).toBeNull()
})

test('gün aralığı İstanbul gününden', () => {
  // 22:30Z = ertesi gün 01:30 İstanbul
  const r = dayRange(1, 2, new Date('2026-12-19T22:30:00Z'))
  expect(r).toEqual(['2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22'])
})
