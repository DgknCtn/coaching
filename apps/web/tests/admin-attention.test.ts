import { describe, expect, it } from 'vitest'
import { adminAttention } from '@iz/shared/admin/attention'
import type { Overview, SystemStatus } from '@iz/shared/admin/types'

// Yönetici "dikkat" listesi web ve mobilde aynı kuraldan (ortak paket).
const overview: Overview = {
  total_workspaces: 5, trial_workspaces: 2, licensed_workspaces: 3, total_students: 28, open_tickets: 0,
  revenue_kurus: 0, pending_kurus: 0, expiring_trials: 0, awaiting_payment: 0, at_student_limit: 0, unmatched_orders: 0,
}
const now = Date.parse('2026-12-17T12:00:00Z')
const system = (started: string, ok: boolean | null = true): SystemStatus => ({
  db_bytes: 0, tables: [], purge_overdue: 0, deletion_pending: 0, deletion_due: 0, pin_locked: 0, rate_limit_rows: 0,
  cron: [{ job: 'purge-auth-events', started_at: started, ok, affected: 0, error: null }],
})

describe('adminAttention', () => {
  it('her şey yolundaysa boş', () => {
    expect(adminAttention(overview, system('2026-12-17T03:00:00Z'), now)).toEqual([])
  })
  it('maddeler doğru hedefe gider', () => {
    const items = adminAttention({ ...overview, open_tickets: 2, expiring_trials: 1 }, { ...system('2026-12-17T03:00:00Z'), deletion_due: 1 }, now)
    expect(items.map(i => i.target)).toEqual(['gelir', 'talepler', 'uyum'])
    expect(items[0].tone).toBe('destructive')
  })
  it('saklama temizliği 48 saattir çalışmadıysa ya da başarısızsa uyarır', () => {
    expect(adminAttention(null, system('2026-12-14T03:00:00Z'), now)[0].text).toMatch(/48 saatte çalışmadı/)
    expect(adminAttention(null, system('2026-12-17T03:00:00Z', false), now)[0].text).toMatch(/başarısız/)
  })
})
