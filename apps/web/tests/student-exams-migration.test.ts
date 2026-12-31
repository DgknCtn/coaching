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

// Revize 5.0 · 207: dağılım öğrenciden bağımsız, sınavın satırı kopya.
describe('207 · sınav konu dağılımları', () => {
  const sql = readRepo('supabase/migrations/207_exam_distributions.sql')
  it('dağılım silinmez: silme izni verilmez, öğrenci bilgisi taşımaz', () => {
    expect(sql).not.toMatch(/GRANT[^;]*DELETE[^;]*ON public\.exam_distributions\b/)
    const table = /CREATE TABLE IF NOT EXISTS public\.exam_distributions \(([\s\S]*?)\n\);/.exec(sql)![1]
    expect(table).not.toMatch(/student/)
  })
  it('sınav satırında soru sayısı boş kalabilir (tahmin yazılmaz)', () => {
    const table = /CREATE TABLE IF NOT EXISTS public\.student_exam_rows \(([\s\S]*?)\n\);/.exec(sql)![1]
    expect(table).toMatch(/questions\s+SMALLINT(?! NOT NULL)/)
  })
  it('MEB tablosunu yalnız platform yöneticisi, gerekçeyle yazar', () => {
    const fn = sql.slice(sql.indexOf('FUNCTION public.admin_import_exam_distributions'))
    expect(fn).toMatch(/is_platform_admin/)
    expect(fn).toMatch(/record_admin_action\(\s*'exam_distribution\.import'/)
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.admin_import_exam_distributions\(TEXT, JSONB\) FROM PUBLIC, anon;/)
  })
})
