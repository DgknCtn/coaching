import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'

// YAPAY ZEKÂ BİLGİLENDİRMESİ ONAYI (167 · Apple 5.1.2(i), KVKK).
//
// AI özeti, öğrencinin haftalık çalışma sayılarını ve kitap adlarını
// Vercel AI Gateway üzerinden Anthropic modeline gönderir. Öğretmen bunu
// sağlayıcı adıyla gösteren bilgilendirmeyi onaylamadan özet üretilmez.
// Onay kişinin kendi profilinde tutulur (profiles_select_own).

export async function hasAiConsent(supabase: SupabaseClient, authUserId?: string): Promise<boolean> {
  // Mobil uçta istemci oturum saklamaz; kullanıcı kimliği belirteçten gelir.
  const userId = authUserId ?? (await supabase.auth.getUser()).data.user?.id
  if (!userId) return false
  const { data } = await supabase
    .from('profiles')
    .select('ai_consent_at')
    .eq('auth_user_id', userId)
    .maybeSingle()
  return Boolean((data as { ai_consent_at: string | null } | null)?.ai_consent_at)
}
