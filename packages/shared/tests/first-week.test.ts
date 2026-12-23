import { describe, expect, it, vi } from 'vitest'
import { ensureFirstWeek } from '../src/services/teacher-homework'

const now = new Date('2026-12-23T09:00:00Z')
function dbWith(flows: { id: string }[], error: { message: string } | null = null) {
  const rpc = vi.fn(async () => ({ data: 'f1', error: null }))
  const q = { select: () => q, eq: () => q, limit: async () => ({ data: error ? null : flows, error }) }
  return { db: { from: () => q, rpc } as never, rpc }
}

describe('ensureFirstWeek: ilk ödev öğrencinin Haftam ekranında görünsün', () => {
  it('hiç haftası yoksa teslim gününün sonuna kadar süren hafta açar', async () => {
    const { db, rpc } = dbWith([])
    await ensureFirstWeek(db, { studentId: 's1', dueDate: '2026-12-30' }, now)
    expect(rpc).toHaveBeenCalledWith('open_weekly_flow', {
      p_student_id: 's1',
      p_starts_at: now.toISOString(),
      p_due_at: '2026-12-30T20:59:00.000Z',
      p_due_source: 'custom',
      p_anchor_service_id: null,
    })
  })
  it('önceden haftası olan öğrencide hafta açmaz: o karar öğretmenin', async () => {
    const { db, rpc } = dbWith([{ id: 'eski' }])
    await ensureFirstWeek(db, { studentId: 's1', dueDate: '2026-12-30' }, now)
    expect(rpc).not.toHaveBeenCalled()
  })
  it('haftalar okunamazsa hafta açmaz', async () => {
    const { db, rpc } = dbWith([], { message: 'x' })
    await ensureFirstWeek(db, { studentId: 's1', dueDate: '2026-12-30' }, now)
    expect(rpc).not.toHaveBeenCalled()
  })
})
