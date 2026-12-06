import { describe, expect, it } from 'vitest'
import { studyStreak } from '../src/haftam'

// §6.9 çalışma serisi. Gün UTC tarihiyle (test kararlı olsun).
const day = (d: Date) => d.toISOString().slice(0, 10)
const today = new Date('2026-12-06T12:00:00Z')

describe('çalışma serisi', () => {
  it('bugünden geriye ardışık teslim günleri', () => {
    expect(studyStreak(['2026-12-06T08:00:00Z', '2026-12-05T20:00:00Z', '2026-12-04T09:00:00Z', '2026-12-02T09:00:00Z'], today, day)).toBe(3)
  })
  it('bugün teslim yoksa seri dünden sayılır', () => {
    expect(studyStreak(['2026-12-05T08:00:00Z', '2026-12-04T08:00:00Z'], today, day)).toBe(2)
  })
  it('dün de yoksa seri sıfır; aynı gün iki teslim bir gün sayılır', () => {
    expect(studyStreak(['2026-12-04T08:00:00Z'], today, day)).toBe(0)
    expect(studyStreak(['2026-12-06T08:00:00Z', '2026-12-06T09:00:00Z'], today, day)).toBe(1)
    expect(studyStreak([], today, day)).toBe(0)
  })
})
