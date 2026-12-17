import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { archiveStudent, createStudent, updateStudent } from '@iz/shared/services/teacher-students'

// ÖĞRENCİ SERVİSİ (web + mobil ortak). Şema trim'i yazılır, veli telefonu
// yeni öğrencide zorunlu, düzenlemede tanımsız alan ezilmez, arşiv RPC +
// denetim kaydı.

function fakeDb() {
  const calls: { table?: string; op: string; payload?: unknown }[] = []
  const chain = (table: string) => ({
    insert: (payload: unknown) => {
      calls.push({ table, op: 'insert', payload })
      return { select: () => ({ single: async () => ({ data: { id: 'stu-1' }, error: null }) }), then: (r: (v: unknown) => void) => r({ error: null }) }
    },
    upsert: async (payload: unknown) => {
      calls.push({ table, op: 'upsert', payload })
      return { error: null }
    },
    update: (payload: unknown) => {
      calls.push({ table, op: 'update', payload })
      return { eq: () => ({ eq: async () => ({ error: null }) }) }
    },
  })
  const db = {
    from: vi.fn((t: string) => chain(t)),
    rpc: vi.fn(async (name: string, args: unknown) => {
      calls.push({ op: `rpc:${name}`, payload: args })
      return { error: null }
    }),
  }
  return { db: db as unknown as SupabaseClient, calls }
}

describe('createStudent', () => {
  it('Revize 3.2 S4: veli telefonu olmadan da kaydedilir (önerilir, zorunlu değil)', async () => {
    const { db, calls } = fakeDb()
    const r = await createStudent(db, { workspaceId: 'w', profileId: 'p' }, { fullName: 'Ali Veli' })
    expect(r).toEqual({ success: true, studentId: 'stu-1' })
    const student = calls.find(c => c.table === 'students')!.payload as Record<string, unknown>
    expect(student.guardian_phone).toBeNull()
    // Profil alanı gelmediyse öğretmen profiline hiç yazılmaz.
    expect(calls.some(c => c.table === 'student_teacher_profiles')).toBe(false)
  })

  it('Revize 3.2 S4: veli/okul bilgisi students satırına DEĞİL öğretmene özel tabloya yazılır', async () => {
    const { db, calls } = fakeDb()
    await createStudent(
      db,
      { workspaceId: 'w', profileId: 'p' },
      { fullName: 'Ali Veli', guardianName: ' Ayşe Veli ', guardianRelation: 'anne', school: 'Atatürk Lisesi', schoolClass: '12-B' }
    )
    const student = calls.find(c => c.table === 'students')!.payload as Record<string, unknown>
    expect(Object.keys(student).some(k => /guardian_name|school|prep/.test(k))).toBe(false)
    const prof = calls.find(c => c.table === 'student_teacher_profiles')!.payload as Record<string, unknown>
    expect(prof).toMatchObject({ student_id: 'stu-1', workspace_id: 'w', guardian_name: 'Ayşe Veli', guardian_relation: 'anne', school: 'Atatürk Lisesi', school_class: '12-B' })
  })

  it('geçersiz profil alanı kayıttan ÖNCE reddedilir (yarım kayıt yok)', async () => {
    const { db, calls } = fakeDb()
    const r = await createStudent(db, { workspaceId: 'w', profileId: 'p' }, { fullName: 'Ali Veli', guardian2Phone: '12' })
    expect(r.error).toBeTruthy()
    expect(calls).toHaveLength(0)
  })

  it('kırpılmış değer yazılır, pasif hizmet taslağı ve not eklenir', async () => {
    const { db, calls } = fakeDb()
    const r = await createStudent(
      db,
      { workspaceId: 'w', profileId: 'p' },
      { fullName: '  Ayşe Yılmaz ', guardianPhone: '05321234567', examType: '', notes: 'İlk görüşme' },
      ['kocluk_online', 'bilinmeyen']
    )
    expect(r).toEqual({ success: true, studentId: 'stu-1' })
    const student = calls.find(c => c.table === 'students')!.payload as Record<string, unknown>
    expect(student.full_name).toBe('Ayşe Yılmaz')
    expect(student.exam_type).toBeNull()
    const services = calls.find(c => c.table === 'student_services')!.payload as Record<string, unknown>[]
    expect(services).toHaveLength(1)
    expect(services[0]).toMatchObject({ kind: 'kocluk', medium: 'online', status: 'passive' })
    expect(calls.some(c => c.op === 'rpc:add_academic_note')).toBe(true)
  })
})

describe('updateStudent', () => {
  it('tanımsız not ve veli telefonu ezilmez', async () => {
    const { db, calls } = fakeDb()
    await updateStudent(db, { workspaceId: 'w' }, 'stu-1', { fullName: 'Ali' })
    const payload = calls[0].payload as Record<string, unknown>
    expect('notes' in payload).toBe(false)
    expect('guardian_phone' in payload).toBe(false)
  })
})

describe('archiveStudent', () => {
  it('geçersiz kimlik reddedilir; geçerlide RPC + denetim', async () => {
    const { db, calls } = fakeDb()
    expect((await archiveStudent(db, { workspaceId: 'w' }, 'x')).error).toBeTruthy()
    const id = '11111111-1111-4111-8111-111111111111'
    expect(await archiveStudent(db, { workspaceId: 'w' }, id)).toEqual({ success: true })
    expect(calls.map(c => c.op)).toEqual(['rpc:archive_student', 'rpc:log_audit_event'])
  })
})
