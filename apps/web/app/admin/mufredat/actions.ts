'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { dbErrorToTr } from '@/lib/auth-errors'
import type { ImportItem } from '@iz/shared/exam-distribution'
import { normalizeTymmUrl, parseTymmCoursePage, parseTymmThemePage, themesToPasteText } from '@/lib/tymm-html'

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

/**
 * SINAV KONU DAĞILIMLARI (207). Aynı yazılının eski dağılımı silinmez,
 * pasife alınır; kayıtlı sınavların kendi satırları değişmez.
 */
export async function importExamDistributionsAction(items: ImportItem[], reason: string): Promise<{ error?: string; count?: number }> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('admin_import_exam_distributions' as never, {
    p_reason: reason,
    p_items: items.map(i => ({
      name: i.name, kind: i.kind, school_year: i.schoolYear, grade: i.grade, subject: i.subject, term: i.term, exam_no: i.examNo,
      scenario_no: i.scenarioNo, exam_date: i.examDate, source: i.source, source_date: i.sourceDate, rows: i.rows,
    })),
  } as never)
  if (error) return { error: dbErrorToTr(error.message) }
  revalidatePath('/admin/mufredat')
  return { count: data as unknown as number }
}

/**
 * TYMM BAĞLANTISINDAN ALMA. Sunucu yalnız tymm.meb.gov.tr'ye gider
 * (normalizeTymmUrl; yönlendirme izlenmez), sınıf sayfasındaki tema
 * sayfalarını okur ve yapıştırma metnini döner. KAYDETMEZ: metin ekranda
 * yapıştırma ile aynı önizlemeden geçer, gerekçeyle yönetici kaydeder.
 */
export async function importTymmAction(raw: string): Promise<
  { error: string } | { text: string; title: string | null; grade: number | null; themes: number; outcomes: number; missing: number }
> {
  const supabase = await createClient()
  const { data: isAdmin } = await supabase.rpc('is_platform_admin')
  if (!isAdmin) return { error: 'Yetkiniz yok.' }

  const target = normalizeTymmUrl(raw)
  if ('error' in target) return target

  try {
    let title: string | null = null
    let grade: number | null = null
    let unitUrls = [target.url]
    if (target.kind === 'course') {
      const course = parseTymmCoursePage(await fetchTymm(target.url))
      ;({ title, grade } = course)
      unitUrls = course.unitUrls.slice(0, 20)
      if (unitUrls.length === 0) return { error: 'Sayfada tema bağlantısı bulunamadı. Sayfa düzeni değişmiş olabilir; metni yapıştırarak girin.' }
    }
    const pages = await Promise.all(unitUrls.map(async u => parseTymmThemePage(await fetchTymm(u))))
    const themes = pages.filter((p): p is NonNullable<typeof p> => p !== null)
    if (themes.length === 0) return { error: 'Tema sayfaları okunamadı. Sayfa düzeni değişmiş olabilir; metni yapıştırarak girin.' }
    return {
      text: themesToPasteText(themes),
      title,
      grade,
      themes: themes.length,
      outcomes: themes.reduce((s, t) => s + t.lines.filter(l => !/^[a-zçğıöşü]\)/.test(l)).length, 0),
      missing: pages.length - themes.length,
    }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'TYMM sitesine ulaşılamadı.' }
  }
}

async function fetchTymm(url: string): Promise<string> {
  const res = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
    headers: { 'user-agent': 'Mozilla/5.0 (IZ mufredat)', accept: 'text/html' },
    cache: 'no-store',
  }).catch(() => {
    throw new Error('TYMM sitesine ulaşılamadı. Biraz sonra tekrar deneyin.')
  })
  if (!res.ok) throw new Error(`TYMM sitesi ${res.status} döndü. Biraz sonra tekrar deneyin.`)
  const html = await res.text()
  if (html.length > 2_000_000) throw new Error('TYMM sayfası beklenenden büyük.')
  return html
}
