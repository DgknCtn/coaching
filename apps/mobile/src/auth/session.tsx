import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'

import {
  landingArea,
  resolveActiveWorkspaceId,
  rolesInWorkspace,
  type LandingArea,
  type WorkspaceMembership,
} from '@iz/shared/active-workspace'
import { api } from '@/lib/api'
import { prefs } from '@/lib/prefs'
import { supabase } from '@/lib/supabase'
import { registerPushIfPermitted, unregisterPush } from '@/lib/push'

// OTURUM VE ROL (docs/mobile-plan.md §3.3, §5.2).
//
// Girişten sonra web'in kök sayfasıyla (apps/web/app/page.tsx) AYNI adımlar:
// profil → aktif üyelikler → aktif alan (cihaz tercihi → varsayılan → ilk)
// → panel (landingArea). Panel çıkmazsa erişim durumu sorulur
// (get_workspace_access_state, web'in /erisim sayfasıyla aynı kaynak).
// Rol yönlendirmesi yalnız arayüz kuralıdır; veriyi RLS korur.

export type AccessState =
  | { kind: 'ok'; area: LandingArea; workspaceId: string; roles: string[] }
  | { kind: 'closed'; isTeacher: boolean; workspaceName: string | null }
  | { kind: 'none' }
  | { kind: 'error' }

export type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | {
      status: 'signedIn'
      session: Session
      profile: { id: string; fullName: string | null }
      access: AccessState
    }

type AuthContextValue = {
  state: AuthState
  signIn: (identifier: string, secret: string) => Promise<{ error?: string }>
  signOut: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

type AccessRow = { workspace_name: string | null; role: string; blocked_reason: string | null }

async function resolveAccess(session: Session): Promise<AuthState> {
  // Supabase sorguları hatada fırlatmaz, `error` döndürür; ağ hatası
  // "erişim yok" sanılmasın diye açıkça yükseltilir.
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, full_name, default_workspace_id')
    .eq('auth_user_id', session.user.id)
    .maybeSingle()
  if (profileError) throw profileError
  if (!profile) return { status: 'signedIn', session, profile: { id: '', fullName: null }, access: { kind: 'none' } }

  const { data: rows, error: membersError } = await supabase
    .from('workspace_members')
    .select('role, workspace_id')
    .eq('profile_id', profile.id)
    .eq('status', 'active')
    .order('created_at', { ascending: true })
  if (membersError) throw membersError
  const memberships: WorkspaceMembership[] = (rows ?? []).map(r => ({
    workspaceId: r.workspace_id as string,
    role: r.role as string,
  }))
  const activeId = resolveActiveWorkspaceId(
    memberships,
    await prefs.activeWorkspace(),
    (profile.default_workspace_id as string | null) ?? null
  )
  const roles = rolesInWorkspace(memberships, activeId)
  const area = landingArea(roles)
  const base = { status: 'signedIn' as const, session, profile: { id: profile.id as string, fullName: (profile.full_name as string | null) ?? null } }
  if (area && activeId) return { ...base, access: { kind: 'ok', area, workspaceId: activeId, roles } }

  // Askıya alınan ya da süresi dolan alan RLS gereği üyelerine görünmez;
  // durum bilgisini yalnız çağıranın kendi üyeliklerine bakan RPC verir.
  const { data, error: accessError } = await supabase.rpc('get_workspace_access_state')
  if (accessError) throw accessError
  const access = (data ?? []) as AccessRow[]
  if (access.length === 0) return { ...base, access: { kind: 'none' } }
  const row = access[0]
  return {
    ...base,
    access: {
      kind: 'closed',
      isTeacher: row.role === 'owner' || row.role === 'teacher',
      workspaceName: row.workspace_name,
    },
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })

  const apply = useCallback(async (session: Session | null) => {
    if (!session) {
      setState({ status: 'signedOut' })
      return
    }
    try {
      const next = await resolveAccess(session)
      setState(next)
      // İzin daha önce verildiyse anahtar bu hesaba bağlanır (istem yok).
      if (next.status === 'signedIn' && next.access.kind === 'ok') void registerPushIfPermitted()
    } catch {
      // Ağ hatası: oturum geçerli ama rol çözülemedi. "Erişim yok" demek
      // yanlış olurdu; ekran tekrar denemeyi sunar (refresh).
      setState({ status: 'signedIn', session, profile: { id: '', fullName: null }, access: { kind: 'error' } })
    }
  }, [])

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => apply(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      // Belirteç yenilemesi rolü değiştirmez; yalnız giriş/çıkışta çözülür.
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') void apply(session)
    })
    return () => sub.subscription.unsubscribe()
  }, [apply])

  const signIn = useCallback(async (identifier: string, secret: string) => {
    const res = await api<{ session: { access_token: string; refresh_token: string } }>('/api/mobile/auth/login', {
      body: { identifier, secret },
    })
    if (!res.ok) return { error: res.error }
    const { error } = await supabase.auth.setSession(res.data.session)
    if (error) return { error: 'Oturum açılamadı; tekrar deneyin.' }
    return {}
  }, [])

  const signOut = useCallback(async () => {
    // Önce bu cihazın bildirim anahtarı hesaptan ayrılır (oturum hâlâ açık),
    // sonra sunucuya çıkış kaydı (O-04), en son bu cihazın oturumu kapanır.
    await unregisterPush()
    await api('/api/mobile/auth/logout', { method: 'POST', body: {}, auth: true })
    await supabase.auth.signOut({ scope: 'local' })
    await prefs.setActiveWorkspace(null)
  }, [])

  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getSession()
    await apply(data.session)
  }, [apply])

  const value = useMemo(() => ({ state, signIn, signOut, refresh }), [state, signIn, signOut, refresh])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth AuthProvider içinde kullanılmalı')
  return ctx
}
