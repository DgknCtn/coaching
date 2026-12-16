import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  createAdhocSession,
  loadBookableServices,
  rescheduleSession,
} from '@iz/shared/services/teacher-sessions'

// GÖRÜŞME SERVİSİ (web + mobil ortak): taşıma sonrası "akış teslimi
// taşınsın mı?" SORUSU (R7/05 kabul #11) yalnız ana temasta ve aktif,
// ana temastan türeyen akışta sorulur; özel teslimde hatırlatma döner.

const SID = '11111111-1111-4111-8111-111111111111'
const SESSION = '22222222-2222-4222-8222-222222222222'
const COACH = '33333333-3333-4333-8333-333333333333'
const LESSON = '44444444-4444-4444-8444-444444444444'

const service = (id: string, kind: 'kocluk' | 'ders', extra: Record<string, unknown> = {}) => ({
  id,
  kind,
  participation: 'birebir',
  medium: 'online',
  weekday: 3,
  start_time: '20:00:00',
  start_date: '2026-09-01',
  status: 'active',
  submission_offset_minutes: 0,
  is_main_contact: false,
  ...extra,
})

function fakeDb(tables: Record<string, unknown[]>) {
  const rpc = vi.fn(async (_name: string, _args: unknown) => ({ data: 'new-session', error: null }))
  const from = vi.fn((table: string) => {
    const rows = tables[table] ?? []
    const q = {
      select: () => q,
      eq: () => q,
      maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
      then: (r: (v: unknown) => void) => r({ data: rows, error: null }),
    }
    return q
  })
  return { db: { from, rpc } as unknown as SupabaseClient, rpc }
}

const input = { studentId: SID, sessionId: SESSION, newAtIso: '2026-12-17T18:00:00.000Z' }

describe('rescheduleSession → moveDue', () => {
  it('ana temas + ana temastan türeyen aktif akış: SORU, teslim payı düşülerek', async () => {
    const { db, rpc } = fakeDb({
      service_sessions: [{ service_id: COACH }],
      student_services: [service(COACH, 'kocluk', { submission_offset_minutes: 360 }), service(LESSON, 'ders')],
      weekly_flows: [{ id: 'flow-1', due_at: '2026-12-16T17:00:00.000Z', due_source: 'anchor', status: 'active' }],
    })
    const r = await rescheduleSession(db, { workspaceId: 'w' }, input)
    expect(r).toEqual({
      success: true,
      moveDue: { kind: 'ask', flowId: 'flow-1', currentDueAt: '2026-12-16T17:00:00.000Z', proposedDueAt: '2026-12-17T12:00:00.000Z' },
    })
    // Teslim KENDİLİĞİNDEN taşınmaz: yalnız reschedule + denetim.
    expect(rpc.mock.calls.map(c => c[0])).toEqual(['reschedule_session', 'log_audit_event'])
  })

  it('özel son teslim: soru yerine hatırlatma', async () => {
    const { db } = fakeDb({
      service_sessions: [{ service_id: COACH }],
      student_services: [service(COACH, 'kocluk')],
      weekly_flows: [{ id: 'flow-1', due_at: '2026-12-16T17:00:00.000Z', due_source: 'custom', status: 'active' }],
    })
    const r = await rescheduleSession(db, { workspaceId: 'w' }, input)
    expect(r.success && r.moveDue).toEqual({ kind: 'locked', currentDueAt: '2026-12-16T17:00:00.000Z' })
  })

  it('ana temas olmayan oturum: hiç sorulmaz', async () => {
    const { db } = fakeDb({
      service_sessions: [{ service_id: LESSON }],
      student_services: [service(COACH, 'kocluk'), service(LESSON, 'ders')],
      weekly_flows: [{ id: 'flow-1', due_at: 'x', due_source: 'anchor', status: 'active' }],
    })
    const r = await rescheduleSession(db, { workspaceId: 'w' }, input)
    expect(r.success && r.moveDue).toBeNull()
  })

  it('geçersiz tarih RPC çağırmadan reddedilir', async () => {
    const { db, rpc } = fakeDb({})
    expect((await rescheduleSession(db, { workspaceId: 'w' }, { ...input, newAtIso: 'yarın' })).error).toBeTruthy()
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('createAdhocSession', () => {
  it('süre sınırı RPC öncesi; ek ders bayrağı RPC ve denetime gider', async () => {
    const { db, rpc } = fakeDb({})
    const base = { studentId: SID, serviceId: COACH, plannedAtIso: '2026-12-18T15:00:00.000Z' }
    expect((await createAdhocSession(db, { workspaceId: 'w' }, { ...base, durationMinutes: 2 })).error).toBeTruthy()
    expect(rpc).not.toHaveBeenCalled()
    expect(await createAdhocSession(db, { workspaceId: 'w' }, { ...base, isExtra: true, durationMinutes: 60 })).toEqual({ success: true, sessionId: 'new-session' })
    expect(rpc.mock.calls[0]).toEqual(['create_adhoc_session', expect.objectContaining({ p_is_extra: true, p_duration_minutes: 60 })])
  })
})

describe('loadBookableServices', () => {
  it('grup dersi ve arşivli öğrenci elenir, Türkçe sıralı', async () => {
    const { db } = fakeDb({
      student_services: [
        { id: 'a', student_id: 's1', kind: 'ders', participation: 'birebir', medium: 'online', cadence: 'esnek', status: 'active' },
        { id: 'b', student_id: 's2', kind: 'kocluk', participation: 'birebir', medium: 'yuz_yuze', cadence: 'haftada_1', status: 'active' },
        { id: 'g', student_id: 's1', kind: 'ders', participation: 'grup', medium: 'online', cadence: 'haftada_1', status: 'active' },
        { id: 'x', student_id: 'arsiv', kind: 'ders', participation: 'birebir', medium: 'online', cadence: null, status: 'active' },
      ],
      // Sorgu status=active süzer; sahte veri yalnız aktif öğrencileri döndürür.
      students: [
        { id: 's1', full_name: 'Zehra' },
        { id: 's2', full_name: 'Çınar' },
      ],
    })
    const r = await loadBookableServices(db, 'w')
    expect(r.map(s => s.id)).toEqual(['b', 'a'])
    expect(r[0].label).toBe('Koçluk · yüz yüze')
  })
})
