import { describe, expect, it } from 'vitest'
import { parseRunning } from '@iz/shared/focus'
import { readRepo } from './helpers/repo'

// §5.1-5 odak zamanlayıcısı (183): öğrenci yalnız kendine yazar, kimse
// güncelleyemez, veli göremez; süre sınırları veritabanında.
const sql = readRepo('supabase/migrations/183_focus_sessions.sql')

describe('183 odak oturumları', () => {
  it('RLS açık, anon kapalı, güncelleme yetkisi yok', () => {
    expect(sql).toMatch(/ENABLE ROW LEVEL SECURITY/)
    expect(sql).toMatch(/REVOKE ALL ON public\.student_focus_sessions FROM PUBLIC, anon, authenticated;/)
    expect(sql).toMatch(/GRANT SELECT, INSERT, DELETE ON public\.student_focus_sessions TO authenticated;/)
    expect(sql).not.toMatch(/FOR UPDATE/)
  })
  it('ekleme yalnız öğrencinin kendisi; okuma öğretmen ya da öğrenci, veli yok', () => {
    const insert = sql.slice(sql.indexOf('focus_sessions_insert ON'), sql.indexOf('focus_sessions_delete ON'))
    expect(insert).toMatch(/is_student_self\(student_id\)/)
    expect(insert).not.toMatch(/has_workspace_role/)
    expect(sql).not.toMatch(/is_parent_of_student/)
  })
  it('süre 1–180 dakika, başlangıç makul aralıkta', () => {
    expect(sql).toMatch(/CHECK \(minutes BETWEEN 1 AND 180\)/)
    expect(sql).toMatch(/started_at <= created_at \+ INTERVAL '5 minutes'/)
  })
  it('öğrenci ve öğretmen ekranlarına bağlı', () => {
    expect(readRepo('apps/web/app/(dashboard)/student/haftam/page.tsx')).toMatch(/<FocusTimer/)
    expect(readRepo('apps/web/app/(dashboard)/student/layout.tsx')).toMatch(/<FocusBar studentId=\{student\.id\}/)
    expect(readRepo('apps/web/app/(dashboard)/teacher/students/[studentId]/page.tsx')).toMatch(/<StudyTimeCard/)
    // Ödevin üç görünümünden de başlatılabilir.
    for (const f of ['haftam/day-view.tsx', 'haftam/task-card.tsx', 'homework-list.tsx']) {
      expect(readRepo(`apps/web/app/(dashboard)/student/${f}`), f).toMatch(/<FocusStart/)
    }
  })
})

describe('202 sayaç bir işe bağlanır', () => {
  const work = readRepo('supabase/migrations/202_focus_session_work.sql')
  it('yeni yetki ya da politika açmaz; veli hâlâ göremez', () => {
    expect(work).not.toMatch(/\bGRANT\b|CREATE POLICY|is_parent_of_student/)
  })
  it('ad ve ayrıntı sınırlı, ayrıntı tek başına yazılamaz', () => {
    expect(work).toMatch(/BETWEEN 1 AND 120/)
    expect(work).toMatch(/work_title IS NOT NULL AND char_length\(work_detail\) <= 160/)
  })
})

describe('süren sayaç', () => {
  it('bozuk ya da eksik kayıt sayacı başlatmaz', () => {
    expect(parseRunning(null)).toBeNull()
    expect(parseRunning('{')).toBeNull()
    expect(parseRunning('{"id":"a","startedAt":0}')).toBeNull()
    expect(parseRunning('{"id":"a","startedAt":5,"work":null}')).toMatchObject({ id: 'a', startedAt: 5 })
  })
})
