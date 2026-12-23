import { describe, expect, it } from 'vitest'
import { loadWeekTrails } from '../src/loaders/week-trails'

// 23 Aralık 2026 çarşamba; hafta 21–27 Aralık.
const NOW = new Date('2026-12-23T09:00:00Z')
type Row = { planned_for_date: string | null; submitted_at: string | null; homework_batches: { student_id: string } }
const item = (student_id: string, planned_for_date: string | null, submitted_at: string | null = null): Row => ({ planned_for_date, submitted_at, homework_batches: { student_id } })

function fakeDb(rows: Row[], error: { message: string } | null = null) {
  const q: Record<string, unknown> = {}
  for (const k of ['select', 'eq', 'neq', 'or', 'order']) q[k] = () => q
  q.range = async (from: number, to: number) => ({ data: error ? null : rows.slice(from, to + 1), error })
  return { from: () => q } as never
}

describe('loadWeekTrails: bütün sınıfın haftası tek sorguda', () => {
  it('her öğrenci kendi yedi gününü alır', async () => {
    const trails = await loadWeekTrails(
      fakeDb([item('a', '2026-12-21', '2026-12-21T15:00:00Z'), item('a', '2026-12-23'), item('b', null, '2026-12-22T15:00:00Z')]),
      'w1',
      NOW
    )
    const a = trails!.get('a')!
    expect(a.map(d => d.date)).toEqual(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'])
    expect(a[0]).toMatchObject({ total: 1, done: 1 })
    expect(a[2]).toMatchObject({ total: 1, done: 0 })
    expect(trails!.get('b')![1]).toMatchObject({ total: 1, done: 1 })
  })
  it('işi olmayan öğrencinin izi yoktur; hata "boş hafta" gibi gösterilmez', async () => {
    expect((await loadWeekTrails(fakeDb([]), 'w1', NOW))!.get('a')).toBeUndefined()
    expect(await loadWeekTrails(fakeDb([], { message: 'x' }), 'w1', NOW)).toBeNull()
  })
})
