import { describe, expect, it } from 'vitest'
import { teacherFocus } from '../src/teacher-focus'

// Öğretmenin "Bugün" ekranındaki tek ana iş (docs/mobil-ux-plan.md §6.1).
const now = new Date('2026-12-23T12:00:00+03:00')
const session = (at: string) => ({ id: at, at, kind: 'ders', studentId: 's1', studentName: 'Ada' })
const row = (status: 'geride' | 'plan_yok' | 'yolunda') => ({ studentId: status, name: status, status, reason: '', percent: null })
const base = { approvalCount: 0, sessions: [], roster: [row('yolunda')] }

describe('teacherFocus', () => {
  it('önce onay bekleyen', () => {
    expect(teacherFocus({ ...base, approvalCount: 3, sessions: [session('2026-12-23T15:00:00+03:00')] }, now)).toEqual({ kind: 'approvals' })
  })
  it('sonra bugünün sıradaki dersi; geçen ders sayılmaz', () => {
    const next = session('2026-12-23T15:00:00+03:00')
    expect(teacherFocus({ ...base, sessions: [session('2026-12-23T10:00:00+03:00'), next], roster: [row('geride')] }, now)).toEqual({ kind: 'session', session: next })
  })
  it('sonra geride kalan öğrenci; plansız öğrenci acil iş değil', () => {
    expect(teacherFocus({ ...base, roster: [row('geride'), row('plan_yok')] }, now)).toEqual({ kind: 'behind', student: row('geride') })
    expect(teacherFocus({ ...base, roster: [row('plan_yok')] }, now)).toEqual({ kind: 'calm' })
  })
  it('dersler okunamadıysa çökmez', () => {
    expect(teacherFocus({ ...base, sessions: null }, now)).toEqual({ kind: 'calm' })
  })
})
