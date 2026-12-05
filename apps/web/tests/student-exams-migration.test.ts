import { describe, expect, it } from 'vitest'
import { readRepo } from './helpers/repo'

// İz Revize 3.0 · 174: sınav kayıtları yalnız öğretmene; dosya özel alanda.
describe('174 · okul sınavı', () => {
  const sql = readRepo('supabase/migrations/174_student_exams.sql')
  it('bir sınav tek kayıt: öğrenci + ders + tarih + ad benzersiz', () => {
    expect(sql).toMatch(/CREATE UNIQUE INDEX IF NOT EXISTS uniq_student_exam\s+ON public\.student_exams \(student_id, scope_id, exam_date, lower\(btrim\(name\)\)\)/)
  })
  it('boş, sıfır değildir: puan ve ortalama NULL olabilir', () => {
    expect(sql).toMatch(/score +NUMERIC\(6,2\),/)
    expect(sql).toMatch(/class_average +NUMERIC\(6,2\),/)
  })
  it('yalnız sahip ve öğretmen; anon kapalı', () => {
    expect(sql).toMatch(/REVOKE ALL ON public\.student_exams, public\.student_exam_topics, public\.student_exam_questions FROM PUBLIC, anon;/)
    expect([...sql.matchAll(/has_workspace_role\(workspace_id, ARRAY\['owner', 'teacher'\]\)/g)].length).toBeGreaterThanOrEqual(6)
    expect(sql).not.toMatch(/is_student_self|parent_student_links/)
  })
  it('dosya alanı özel; öğrenci silinince klasörü kuyruğa girer', () => {
    expect(sql).toMatch(/VALUES \(\s*'exam-files', 'exam-files', FALSE/)
    expect(sql).toMatch(/'exam-files', OLD\.workspace_id::TEXT \|\| '\/' \|\| OLD\.id::TEXT \|\| '\/', 'student_deleted'/)
  })
})
