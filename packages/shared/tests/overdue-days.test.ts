import { expect, it } from 'vitest'
import { overdueDays } from '../src/homework-status'

it.each<[string, string | null, string, number]>([
  ['dört gün önce', '2026-12-18', '2026-12-22T12:00:00+03:00', 4],
  ['bugün: gün daha bitmedi', '2026-12-22', '2026-12-22T23:59:00+03:00', 0],
  ['gece yarısını geçince bir gün', '2026-12-22', '2026-12-23T00:01:00+03:00', 1],
  ['ileri tarih', '2026-12-30', '2026-12-22T12:00:00+03:00', 0],
  ['tarih yok', null, '2026-12-22T12:00:00+03:00', 0],
])('gecikme takvim günüyle sayılır: %s', (_, due, now, expected) => {
  expect(overdueDays(due, new Date(now))).toBe(expected)
})
