import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadTeacherStudents } from '../src/loaders/teacher-students'
import { loadTeacherToday } from '../src/loaders/teacher-today'

// Mobil "Bugün" ve "Öğrenciler" durumu web paneliyle aynı girdiden hesaplar.

const NOW = new Date('2026-12-23T12:00:00+03:00')
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString()

type Result = { data: unknown; error: { message: string } | null }
/** Her tablo için hazır yanıt veren sahte istemci; süzgeçler önemsiz. */
function fakeDb(tables: Record<string, Result>): SupabaseClient {
  const from = (table: string) => {
    const result = tables[table] ?? { data: [], error: null }
    const q: Record<string, unknown> = { then: (ok: (r: Result) => unknown) => Promise.resolve(result).then(ok) }
    for (const m of ['select', 'eq', 'neq', 'is', 'in', 'gte', 'lte', 'order', 'limit', 'range']) q[m] = () => q
    return q
  }
  return { from } as unknown as SupabaseClient
}

const student = (id: string, name: string, o: Record<string, unknown> = {}) => ({
  student_id: id,
  student_full_name: name,
  exam_type: 'TYT',
  grade_level: '12',
  weekly_flow_id: 'f',
  flow_started_at: daysAgo(3),
  flow_due_at: daysAgo(-4),
  weekly_total: 20,
  weekly_submitted: 15,
  weekly_submitted_percent: 75,
  approval_pending_count: 0,
  overdue_work_count: 0,
  next_contact_at: null,
  submission_cutoff_at: null,
  status_update_due_at: null,
  last_check_in_at: null,
  days_since_real_work: 0,
  last_planning_at: null,
  last_academic_note_at: null,
  ...o,
})
const batch = (student_id: string, due_date: string, assigned: number, open: number) => ({
  id: student_id + due_date,
  student_id,
  due_date,
  assigned: [{ count: assigned }],
  open: [{ count: open }],
  marked: [{ count: 0 }],
})

const operation: Result = {
  data: [
    student('s1', 'Planı Olmayan', { weekly_flow_id: null, weekly_total: 0 }),
    student('s2', 'Teslim Eden', { approval_pending_count: 5, overdue_work_count: 19 }),
    student('s3', 'Yeni Geciken', { overdue_work_count: 11 }),
    student('s4', 'Az Geciken', { overdue_work_count: 17 }),
    student('s5', 'Ağır Geciken', { overdue_work_count: 51 }),
  ],
  error: null,
}
const batches: Result = {
  data: [
    batch('s2', '2026-12-18', 24, 19),
    batch('s3', '2026-12-22', 11, 11),
    batch('s4', '2026-12-10', 200, 17),
    batch('s5', '2026-12-03', 51, 51),
  ],
  error: null,
}

describe('loadTeacherToday', () => {
  it('dikkat isteyenler: ağır gecikme, geride, plansız; onay bekleyen kendi kartında', async () => {
    const d = await loadTeacherToday(fakeDb({ teacher_student_operation_view: operation, homework_batches: batches }), 'w', NOW)
    expect(d.attention.map(a => [a.name, a.status])).toEqual([
      ['Ağır Geciken', 'mudahale'],
      ['Yeni Geciken', 'geride'],
      ['Planı Olmayan', 'plan_yok'],
    ])
    expect([d.approvalCount, d.approvals.map(a => a.name)]).toEqual([5, ['Teslim Eden']])
  })

  it('kim nerede: ilgi bekleyen üstte, nedeni ve haftanın yüzdesiyle; herkes listede', async () => {
    const d = await loadTeacherToday(fakeDb({ teacher_student_operation_view: operation, homework_batches: batches }), 'w', NOW)
    expect(d.roster.map(r => r.name)).toEqual(['Ağır Geciken', 'Yeni Geciken', 'Teslim Eden', 'Planı Olmayan', 'Az Geciken'])
    expect(d.roster[3]).toMatchObject({ status: 'plan_yok', reason: 'Haftalık plan yok', percent: null })
    expect(d.roster[4].reason).toBe('Yolunda')
  })
})

describe('loadTeacherStudents', () => {
  it('durum geciken sayıya değil, verilen işe göredir', async () => {
    const d = await loadTeacherStudents(fakeDb({ teacher_student_operation_view: operation, homework_batches: batches }), 'w', NOW)
    expect(Object.fromEntries(d.rows.map(r => [r.student_full_name, r.status]))).toEqual({
      'Planı Olmayan': 'plan_yok',
      'Teslim Eden': 'onay_bekliyor',
      'Yeni Geciken': 'geride',
      'Az Geciken': 'yolunda',
      'Ağır Geciken': 'mudahale',
    })
  })

  it('iş yükü okunamazsa liste yine gelir; gecikenler yalnız "Takip Et" olur', async () => {
    const d = await loadTeacherStudents(
      fakeDb({ teacher_student_operation_view: operation, homework_batches: { data: null, error: { message: 'x' } } }),
      'w',
      NOW
    )
    expect(d.rows.find(r => r.student_id === 's5')).toMatchObject({ status: 'takip_et', signals: ['51 geciken çalışma'] })
  })
})
