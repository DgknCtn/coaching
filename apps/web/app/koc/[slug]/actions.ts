'use server'

import type { SupabaseClient } from '@supabase/supabase-js'
import { validateLead, type LeadInput } from '@/lib/coach-page'
import { reportError } from '@/lib/observability'
import { checkRateLimit, rateLimitMessage } from '@/lib/rate-limit'
import { createServiceClient } from '@/lib/supabase/service'

const FAILED = 'İsteğiniz iletilemedi. Birazdan yeniden deneyin.'

/** Oturumsuz ziyaretçinin isteği. Yazma yalnız servis anahtarıyla: sınırlar istemciden atlanamaz. */
export async function requestIntroAction(slug: string, input: LeadInput): Promise<{ success?: boolean; error?: string }> {
  const r = validateLead(input)
  if ('bot' in r) return { success: true }
  if ('error' in r) return r

  const limit = await checkRateLimit('coachLead')
  if (!limit.allowed) return { error: rateLimitMessage(limit.retryAfterSeconds) }

  try {
    const { data, error } = await (createServiceClient() as unknown as SupabaseClient).rpc('submit_coach_lead', {
      p_slug: slug,
      p_name: r.value.name,
      p_phone: r.value.phone,
      p_applicant: r.value.applicant,
      p_grade: r.value.grade,
      p_note: r.value.note,
    })
    if (error) throw new Error(error.message)
    if (data === 'ok') return { success: true }
    return { error: data === 'full' ? 'Bugün çok sayıda istek geldi. Lütfen yarın yeniden deneyin.' : 'Bu sayfa artık yayında değil.' }
  } catch (error) {
    // Yazılan ad ve telefon kayda girmez.
    reportError(error, { scope: 'coach-lead', message: 'Ön görüşme isteği yazılamadı.' })
    return { error: FAILED }
  }
}
