import 'server-only'

import { cookies } from 'next/headers'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ACTIVE_WORKSPACE_COOKIE, resolveActiveWorkspace } from '@/lib/active-workspace'

export interface PurchaseOwner {
  workspaceId: string
  workspaceName: string
  fullName: string
  email: string | null
}

// SATIN ALAN SAHİP. getTeacherContext() süresi bitmiş alanda /erisim'e
// yönlendirir; satın alma ise tam o anda gerekir. Burada yalnız üyeliğe
// bakılır, asıl yetki denetimi create_billing_order'da.
export async function loadPurchaseOwner(db: SupabaseClient): Promise<PurchaseOwner | null> {
  const { data: { user } } = await db.auth.getUser()
  if (!user) return null
  const [{ data: profile }, { data: access }] = await Promise.all([
    db
      .from('profiles')
      .select('full_name, email, default_workspace_id, workspace_members(role, workspace_id, status)')
      .eq('auth_user_id', user.id)
      .single(),
    db.rpc('get_workspace_access_state'),
  ])
  if (!profile) return null
  const owned = ((profile.workspace_members ?? []) as { role: string; workspace_id: string; status: string }[])
    .filter(m => m.status === 'active' && m.role === 'owner')
    .map(m => ({ workspaceId: m.workspace_id, role: m.role }))
  const { workspaceId } = resolveActiveWorkspace(
    owned,
    (await cookies()).get(ACTIVE_WORKSPACE_COOKIE)?.value ?? null,
    profile.default_workspace_id as string
  )
  if (!workspaceId) return null
  const row = ((access ?? []) as { workspace_id: string; workspace_name: string }[]).find(r => r.workspace_id === workspaceId)
  return {
    workspaceId,
    workspaceName: row?.workspace_name ?? '',
    fullName: (profile.full_name as string) ?? '',
    email: (profile.email as string | null) ?? null,
  }
}
