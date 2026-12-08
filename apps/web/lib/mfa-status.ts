import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

// İki aşamalı doğrulama durumu: doğrulanmış doğrulayıcı ve öğretmen paneli
// tercihi (189). Tercih tablosu yoksa ya da okunamazsa "kod sorulsun"
// kabul edilir — güvenli varsayılan.
export async function loadMfaStatus(
  db: SupabaseClient
): Promise<{ factorId: string | null; skipPanel: boolean; isAdmin: boolean; skipAdmin: boolean }> {
  const off = { skipPanel: false, isAdmin: false, skipAdmin: false }
  const { data: factors } = await db.auth.mfa.listFactors()
  const factorId = (factors?.totp ?? []).find(f => f.status === 'verified')?.id ?? null
  const { data: claims } = await db.auth.getClaims()
  const uid = claims?.claims?.sub
  if (!uid) return { factorId, ...off }
  // Yönetim tercihi (192) yalnız yönetici bayraklı hesapta gösterilir.
  const [{ data: profile }, prefRes] = await Promise.all([
    db.from('profiles').select('is_platform_admin').eq('auth_user_id', uid).maybeSingle(),
    // 192 uygulanmamışsa skip_admin_panel kolonu yok: tercih "kod sorulsun".
    db.from('mfa_preferences').select('*').eq('auth_user_id', uid).maybeSingle(),
  ])
  const pref = prefRes.error ? null : (prefRes.data as { skip_teacher_panel?: boolean; skip_admin_panel?: boolean } | null)
  return {
    factorId,
    skipPanel: !!factorId && pref?.skip_teacher_panel === true,
    isAdmin: (profile as { is_platform_admin?: boolean } | null)?.is_platform_admin === true,
    skipAdmin: pref?.skip_admin_panel === true,
  }
}
