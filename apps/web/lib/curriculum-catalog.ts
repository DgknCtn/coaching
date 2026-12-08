import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import type { CurriculumCourse } from '@iz/shared/curriculum-catalog'

// RESMÎ MÜFREDAT KATALOĞUNU OKUR (186). Katalog küçük (ders × tema × çıktı);
// istek başına oturumun istemcisiyle okunur. Tablo yoksa (186 uygulanmamış)
// boş liste döner, çağıran bölümü gizler.

export async function loadCurriculumCatalog(
  db: SupabaseClient,
  opts: { includeInactive?: boolean } = {}
): Promise<{ available: boolean; courses: CurriculumCourse[] }> {
  const { data, error } = await db
    .from('curriculum_courses')
    .select(
      'id, level_exam, subject, code_prefix, grade, name, active, sort_order, curriculum_themes(id, course_id, ord, name, hours, active, curriculum_outcomes(id, theme_id, code, ord, text, process_items, active))'
    )
    .order('sort_order')
    .order('name')
  if (error) return { available: false, courses: [] }
  type Row = {
    id: string; level_exam: string; subject: string; code_prefix: string; grade: number; name: string; active: boolean
    curriculum_themes: {
      id: string; course_id: string; ord: number; name: string; hours: number | null; active: boolean
      curriculum_outcomes: { id: string; theme_id: string; code: string; ord: number; text: string | null; process_items: { key: string; text: string }[]; active: boolean }[]
    }[]
  }
  const keep = <T extends { active: boolean }>(x: T) => opts.includeInactive || x.active
  const courses = ((data ?? []) as unknown as Row[]).filter(keep).map(c => ({
    id: c.id,
    levelExam: c.level_exam,
    subject: c.subject,
    codePrefix: c.code_prefix,
    grade: c.grade,
    name: c.name,
    active: c.active,
    themes: (c.curriculum_themes ?? [])
      .filter(keep)
      .sort((a, b) => a.ord - b.ord)
      .map(t => ({
        id: t.id,
        courseId: t.course_id,
        ord: t.ord,
        name: t.name,
        hours: t.hours,
        active: t.active,
        outcomes: (t.curriculum_outcomes ?? [])
          .filter(keep)
          .sort((a, b) => a.ord - b.ord)
          .map(o => ({
            id: o.id,
            themeId: o.theme_id,
            code: o.code,
            ord: o.ord,
            text: o.text,
            processItems: Array.isArray(o.process_items) ? o.process_items : [],
            active: o.active,
          })),
      })),
  }))
  return { available: true, courses }
}
