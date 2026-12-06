import { describe, expect, it } from 'vitest'
import { MOCK_SUBJECTS, mockExamSchema, netFor, type MockExamType } from '@iz/shared/mock-exams'
import { trendFor, type MockExam } from '@iz/shared/loaders/mock-exams'
import { readRepo } from './helpers/repo'

// 181 (S4-1): deneme karnesi. Ders listesi, soru sayısı ve net kuralı
// TS'te ve SQL'de aynı olmalı.
const sql = readRepo('supabase/migrations/181_mock_exams.sql')
const STUDENT = '00000000-0000-4000-8000-000000000001'

describe('net kuralı', () => {
  it('TYT/AYT: 4 yanlış 1 doğru; LGS: 3 yanlış 1 doğru', () => {
    expect(netFor('TYT', 30, 8)).toBe(28)
    expect(netFor('AYT', 20, 5)).toBe(18.75)
    expect(netFor('LGS', 15, 3)).toBe(14)
    expect(netFor('LGS', 10, 1)).toBe(9.67)
  })

  it('SQL üretilmiş kolon aynı kuralı kullanıyor', () => {
    expect(sql).toMatch(/ROUND\(correct - wrong::NUMERIC \/ CASE WHEN exam_type = 'LGS' THEN 3 ELSE 4 END, 2\)/)
  })
})

describe('ders ve soru tablosu', () => {
  it.each(Object.entries(MOCK_SUBJECTS) as [MockExamType, typeof MOCK_SUBJECTS.TYT][])('%s dersleri SQL ile aynı', (type, subjects) => {
    const block = sql.slice(sql.indexOf(`WHEN '${type}' THEN CASE p_subject`))
    const body = block.slice(0, block.indexOf(' END'))
    for (const s of subjects) expect(body, `${type}/${s.key}`).toContain(`WHEN '${s.key}' THEN ${s.questions}`)
    expect([...body.matchAll(/WHEN '[a-z0-9]+' THEN \d+/g)].length).toBe(subjects.length)
  })

  it('soru sayıları resmî yapıyla: TYT 120, LGS 90', () => {
    const sum = (t: MockExamType) => MOCK_SUBJECTS[t].reduce((a, s) => a + s.questions, 0)
    expect(sum('TYT')).toBe(120)
    expect(sum('LGS')).toBe(90)
  })
})

describe('doğrulama', () => {
  const base = { studentId: STUDENT, examType: 'TYT' as const, name: 'Deneme 1', examDate: '2026-12-06', targetNet: null }
  it('geçerli giriş', () => {
    expect(mockExamSchema.safeParse({ ...base, subjects: [{ subject: 'turkce', correct: 30, wrong: 5, blank: 5 }] }).success).toBe(true)
  })
  it('D+Y+B soru sayısını aşamaz', () => {
    const r = mockExamSchema.safeParse({ ...base, subjects: [{ subject: 'fen', correct: 15, wrong: 5, blank: 1 }] })
    expect(r.success).toBe(false)
  })
  it('türde olmayan ders reddedilir', () => {
    expect(mockExamSchema.safeParse({ ...base, subjects: [{ subject: 'fizik', correct: 1, wrong: 0, blank: 0 }] }).success).toBe(false)
  })
  it('en az bir ders gerekir', () => {
    expect(mockExamSchema.safeParse({ ...base, subjects: [] }).success).toBe(false)
  })
})

describe('erişim', () => {
  it('anon kapalı; sahip/öğretmen yazar; veli yalnız okur', () => {
    expect(sql).toMatch(/REVOKE ALL ON public\.student_mock_exams, public\.student_mock_exam_subjects FROM PUBLIC, anon;/)
    expect(sql).toMatch(/student_mock_exams_parent_read ON public\.student_mock_exams\s+FOR SELECT TO authenticated/)
    expect(sql).toMatch(/student_mock_exam_subjects_parent_read ON public\.student_mock_exam_subjects\s+FOR SELECT TO authenticated/)
    expect([...sql.matchAll(/FOR ALL TO authenticated\s+USING \(\(SELECT public\.has_workspace_role\(workspace_id, ARRAY\['owner', 'teacher'\]\)\)\)/g)].length).toBe(2)
    expect(sql).not.toMatch(/is_student_self/)
  })
  it('ders satırı sınavın türüyle birlikte bağlı (tür karışamaz)', () => {
    expect(sql).toMatch(/FOREIGN KEY \(mock_exam_id, exam_type\)\s+REFERENCES public\.student_mock_exams \(id, exam_type\)/)
  })
})

describe('trend', () => {
  const ex = (id: string, type: MockExamType, date: string, net: number): MockExam => ({ id, examType: type, name: id, examDate: date, targetNet: null, totalNet: net, subjects: [] })
  it('aynı türün son 6 denemesi, eskiden yeniye', () => {
    const list = [ex('a', 'TYT', '2026-12-06', 80), ex('b', 'LGS', '2026-12-05', 60), ex('c', 'TYT', '2026-11-29', 75)]
    expect(trendFor(list, 'TYT').map(e => e.id)).toEqual(['c', 'a'])
    const many = Array.from({ length: 8 }, (_, i) => ex(String(i), 'TYT', `2026-12-0${8 - i}`, i))
    expect(trendFor(many, 'TYT')).toHaveLength(6)
  })
})
