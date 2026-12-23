import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { addDelivery, loadStudentProgress, type StudentProgress } from '../src/loaders/student-progress'

// Çarşamba, İstanbul 12.00.
const NOW = new Date('2026-12-23T09:00:00Z')

function fakeDb(rows: unknown[], error: unknown = null): SupabaseClient {
  const chain: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'order', 'range']) chain[m] = () => chain
  chain.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: error ? null : rows, error }).then(ok)
  return { from: () => chain } as unknown as SupabaseClient
}
const batch = (created: string, due: string, ...items: [submitted: string | null, status: string][]) => ({
  created_at: created,
  due_date: due,
  homework_items: items.map(([submitted_at, status]) => ({ submitted_at, status })),
})
const ctx = { studentId: 's', workspaceId: 'w' }

describe('loadStudentProgress', () => {
  it('seri, toplam palamut ve son sekiz haftanın teslimi', async () => {
    const p = await loadStudentProgress(
      fakeDb([
        batch('2026-12-14T06:00:00Z', '2026-12-20', ['2026-12-18T10:00:00Z', 'completed'], ['2026-12-19T10:00:00Z', 'completed'], ['2026-12-20T10:00:00Z', 'completed']),
        // İstanbul'da 23 Aralık 00:30: gün yerel takvime göre.
        batch('2026-12-21T06:00:00Z', '2026-12-27', ['2026-12-21T10:00:00Z', 'submitted'], ['2026-12-22T10:00:00Z', 'submitted'], ['2026-12-22T21:30:00Z', 'submitted'], [null, 'pending']),
      ]),
      ctx,
      NOW
    )
    expect(p.streak).toEqual({ current: 6, longest: 6 })
    expect(p.acorns).toBe(6)
    expect(p.deliveredToday).toBe(true)
    expect(p.weeks).toHaveLength(8)
    expect(p.weeks.slice(-2)).toEqual([
      { startsOn: '2026-12-14', delivered: 3 },
      { startsOn: '2026-12-21', delivered: 3 },
    ])
    expect(p.weeks[0]).toEqual({ startsOn: '2026-11-02', delivered: 0 })
  })

  it('aktif yükten çıkarılan iş açık sayılmaz; gönderilmişse palamudu kalır', async () => {
    const p = await loadStudentProgress(
      fakeDb([batch('2026-12-14T06:00:00Z', '2026-12-27', ['2026-12-14T10:00:00Z', 'completed'], ['2026-12-15T10:00:00Z', 'cancelled'], [null, 'cancelled'])]),
      ctx,
      NOW
    )
    expect(p.acorns).toBe(2)
    expect(p.streak.current).toBe(2)
  })

  it('sorgu düşerse hata: "0 gün" yanlış bir hüküm olurdu', async () => {
    await expect(loadStudentProgress(fakeDb([], { message: 'x' }), ctx, NOW)).rejects.toBeTruthy()
  })
})

describe('addDelivery: bitirilen iş sunucu beklenmeden sayılır', () => {
  const p: StudentProgress = { streak: { current: 6, longest: 6 }, acorns: 40, deliveredToday: false, lastWeekSoFar: 0, weeks: [{ startsOn: '2026-12-21', delivered: 2 }] }
  it('günün ilk teslimi seriyi bir gün uzatır, sonrakiler yalnız palamut', () => {
    const first = addDelivery(p, 2)
    expect(first).toEqual({ streak: { current: 7, longest: 7 }, acorns: 42, deliveredToday: true, lastWeekSoFar: 0, weeks: [{ startsOn: '2026-12-21', delivered: 4 }] })
    expect(addDelivery(first, 1).streak).toEqual({ current: 7, longest: 7 })
  })
  it('en uzun iz geçilmedikçe değişmez', () => {
    expect(addDelivery({ ...p, streak: { current: 0, longest: 12 } }, 1).streak).toEqual({ current: 1, longest: 12 })
  })
})

it('geçen haftanın aynı gününe kadar biten çalışma (veli kıyası)', async () => {
  // Bugün çarşamba: geçen haftanın pazartesi–çarşambası sayılır, perşembesi sayılmaz.
  const p = await loadStudentProgress(
    fakeDb([batch('2026-12-14T06:00:00Z', '2026-12-20', ['2026-12-14T10:00:00Z', 'completed'], ['2026-12-16T10:00:00Z', 'completed'], ['2026-12-17T10:00:00Z', 'completed'])]),
    ctx,
    NOW
  )
  expect(p.lastWeekSoFar).toBe(2)
})
