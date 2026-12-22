import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { setDataResultReporter } from '../src/data-result'
import { loadStudentWorkloads, workloadOf, workloadsFromBatches, type WorkloadBatchRow } from '../src/loaders/student-workload'

// VERİLEN İŞ (durum hesabının paydası): "17 geciken çalışma"nın ağır mı hafif
// mi olduğunu, kaç işin teslim gününün geldiği söyler.

const NOW = new Date('2026-12-23T12:00:00+03:00')
const n = (count: number) => [{ count }]
const batch = (o: Partial<WorkloadBatchRow> & { student_id: string; due_date: string }): WorkloadBatchRow => ({
  id: `${o.student_id}-${o.due_date}`,
  assigned: n(0),
  open: n(0),
  marked: n(0),
  ...o,
})

describe('workloadsFromBatches', () => {
  it('teslim günü gelen iş, geciken pay ve en eski gecikmenin yaşı', () => {
    const m = workloadsFromBatches(
      [
        batch({ student_id: 's1', due_date: '2026-12-19', assigned: n(37), open: n(37) }),
        batch({ student_id: 's1', due_date: '2026-12-05', assigned: n(29), open: n(7) }),
        batch({ student_id: 's1', due_date: '2026-11-28', assigned: n(16), open: n(0) }),
      ],
      NOW
    )
    expect(m.get('s1')).toEqual({ due: 82, overdue: 44, oldestOverdueDays: 18, open: 44, markedByTeacher: 0 })
  })

  it('teslim günü gelmemiş iş gecikme payına girmez, bekleyen iş sayılır', () => {
    const m = workloadsFromBatches(
      [
        batch({ student_id: 's1', due_date: '2026-12-23', assigned: n(10), open: n(10) }),
        batch({ student_id: 's1', due_date: '2026-12-28', assigned: n(25), open: n(20), marked: n(5) }),
      ],
      NOW
    )
    expect(m.get('s1')).toEqual({ due: 0, overdue: 0, oldestOverdueDays: null, open: 30, markedByTeacher: 5 })
  })

  it('öğrenciler karışmaz; ödevi olmayan öğrenci haritada yoktur', () => {
    const m = workloadsFromBatches(
      [
        batch({ student_id: 's1', due_date: '2026-12-22', assigned: n(11), open: n(11) }),
        batch({ student_id: 's2', due_date: '2026-12-22', assigned: n(4), open: n(0) }),
      ],
      NOW
    )
    expect([m.get('s1')?.overdue, m.get('s2')?.overdue, m.get('s3')]).toEqual([11, 0, undefined])
  })
})

describe('workloadOf', () => {
  const m = workloadsFromBatches([batch({ student_id: 's1', due_date: '2026-12-22', assigned: n(4), open: n(1) })], NOW)
  it('haritada olmayan öğrencinin işi yoktur', () => {
    expect(workloadOf(m, 's9')).toEqual({ due: 0, overdue: 0, oldestOverdueDays: null, open: 0, markedByTeacher: 0 })
    expect(workloadOf(m, 's1')?.due).toBe(4)
  })
  it('harita okunamadıysa iş yükü bilinmiyordur; sıfır değildir', () => {
    expect(workloadOf(null, 's1')).toBeNull()
  })
})

describe('loadStudentWorkloads', () => {
  afterEach(() => setDataResultReporter(null))

  function fakeDb(result: { data: unknown; error: unknown }) {
    const calls: [string, unknown[]][] = []
    const q: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'neq', 'is', 'gte', 'order']) q[m] = vi.fn((...a: unknown[]) => (calls.push([m, a]), q))
    q.range = vi.fn(async (...a: unknown[]) => (calls.push(['range', a]), result))
    return { db: { from: vi.fn(() => q) } as unknown as SupabaseClient, calls }
  }

  it('yalnız sayıları okur: son 30 gün ve sonrası, aktif ödevler, iptaller hariç', async () => {
    const { db, calls } = fakeDb({ data: [], error: null })
    expect(await loadStudentWorkloads(db, 'w1', NOW)).toEqual(new Map())
    expect(String(calls[0][1][0])).not.toContain('title')
    expect(calls).toContainEqual(['eq', ['workspace_id', 'w1']])
    expect(calls).toContainEqual(['eq', ['status', 'active']])
    expect(calls).toContainEqual(['gte', ['due_date', '2026-11-23']])
    expect(calls).toContainEqual(['neq', ['assigned.status', 'cancelled']])
    expect(calls).toContainEqual(['eq', ['open.status', 'pending']])
  })

  it('öğretmenin işaretlediği iş ayrı sayılır; bugün onaylanan ESKİ teslim hareket sayılmaz', async () => {
    const { db, calls } = fakeDb({ data: [], error: null })
    await loadStudentWorkloads(db, 'w1', NOW)
    expect(calls).toContainEqual(['eq', ['marked.status', 'completed']])
    expect(calls).toContainEqual(['is', ['marked.submitted_at', null]])
    expect(calls).toContainEqual(['gte', ['marked.completed_at', '2026-12-16T09:00:00.000Z']])
  })

  it('tek öğrenci için daraltılır', async () => {
    const { db, calls } = fakeDb({ data: [], error: null })
    await loadStudentWorkloads(db, 'w1', NOW, 's1')
    expect(calls).toContainEqual(['eq', ['student_id', 's1']])
  })

  it('okunamazsa boş harita değil null döner ve hata raporlanır', async () => {
    const report = vi.fn()
    setDataResultReporter(report)
    const { db } = fakeDb({ data: null, error: { message: 'x' } })
    expect(await loadStudentWorkloads(db, 'w1', NOW)).toBeNull()
    expect(report).toHaveBeenCalledOnce()
  })
})
