import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'

// YAPAY ZEKÂ BİLGİLENDİRMESİ ONAYI (167 · Apple 5.1.2(i), KVKK).
//
// AI özeti, öğrencinin haftalık çalışma sayılarını ve kitap adlarını
// Vercel AI Gateway üzerinden Anthropic modeline gönderir. Öğretmen bunu
// sağlayıcı adıyla gösteren bilgilendirmeyi onaylamadan özet üretilmez.
// Onay kişinin kendi profilinde tutulur (profiles_select_own).

export async function hasAiConsent(supabase: SupabaseClient): Promise<boolean> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return false
  const { data } = await supabase
    .from('profiles')
    .select('ai_consent_at')
    .eq('auth_user_id', auth.user.id)
    .maybeSingle()
  return Boolean((data as { ai_consent_at: string | null } | null)?.ai_consent_at)
}
