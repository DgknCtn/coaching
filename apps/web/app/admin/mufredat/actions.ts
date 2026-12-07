'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { dbErrorToTr } from '@/lib/auth-errors'

// Resmî müfredat (186). Yetki, kod kuralları ve yönetim kaydı RPC'nin
// İÇİNDE (admin_save_curriculum_course); burada yalnız biçim.

export interface CourseDraft {
  id?: string
  levelExam: string
  subject: string
  codePrefix: string
  grade: number
  name: string
  themes: {
    ord: number
    name: string
    hours: number | null
    outcomes: { code: string; ord: number; text: string; processItems: { key: string; text: string }[] }[]
  }[]
}

export async function saveCurriculumCourseAction(draft: CourseDraft, reason: string): Promise<{ error?: string; id?: string }> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('admin_save_curriculum_course' as never, {
    p_reason: reason,
    p_course: {
      ...(draft.id ? { id: draft.id } : {}),
      level_exam: draft.levelExam,
      subject: draft.subject,
      code_prefix: draft.codePrefix,
      grade: draft.grade,
      name: draft.name,
      themes: draft.themes.map(t => ({
        ord: t.ord,
        name: t.name,
        hours: t.hours,
        outcomes: t.outcomes.map(o => ({ code: o.code, ord: o.ord, text: o.text, process_items: o.processItems })),
      })),
    },
  } as never)
  if (error) return { error: dbErrorToTr(error.message) }
  revalidatePath('/admin/mufredat')
  return { id: data as unknown as string }
}
