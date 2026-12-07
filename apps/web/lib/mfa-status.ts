import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

// İki aşamalı doğrulama durumu: doğrulanmış doğrulayıcı ve öğretmen paneli
// tercihi (189). Tercih tablosu yoksa ya da okunamazsa "kod sorulsun"
// kabul edilir — güvenli varsayılan.
export async function loadMfaStatus(db: SupabaseClient): Promise<{ factorId: string | null; skipPanel: boolean }> {
  const { data: factors } = await db.auth.mfa.listFactors()
  const factorId = (factors?.totp ?? []).find(f => f.status === 'verified')?.id ?? null
  if (!factorId) return { factorId: null, skipPanel: false }
  const { data: claims } = await db.auth.getClaims()
  const uid = claims?.claims?.sub
  if (!uid) return { factorId, skipPanel: false }
  const { data, error } = await db.from('mfa_preferences').select('skip_teacher_panel').eq('auth_user_id', uid).maybeSingle()
  return { factorId, skipPanel: !error && (data as { skip_teacher_panel?: boolean } | null)?.skip_teacher_panel === true }
}
