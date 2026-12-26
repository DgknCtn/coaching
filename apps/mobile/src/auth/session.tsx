import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AppState } from 'react-native'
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
import { clearQueryCache } from '@/lib/query'
import { clearOutbox } from '@/lib/outbox-store'
import { supabase } from '@/lib/supabase'
import { registerPushIfPermitted, unregisterPush } from '@/lib/push'
import { adminMode } from '@/lib/admin-mode'
import { clearActivity, isInactive, lastActivity, limitFor, recordActivity } from '@/lib/inactivity'
import { toast } from '@/ui/toast'
import { t } from '@/i18n'

// OTURUM VE ROL (docs/mobile-plan.md §3.3, §5.2).
//
// Girişten sonra web'in kök sayfasıyla (apps/web/app/page.tsx) AYNI adımlar:
// profil → aktif üyelikler → aktif alan (cihaz tercihi → varsayılan → ilk)
// → panel (landingArea). Panel çıkmazsa erişim durumu sorulur
// (get_workspace_access_state, web'in /erisim sayfasıyla aynı kaynak).
// Rol yönlendirmesi yalnız arayüz kuralıdır; veriyi RLS korur.

export type AccessState =
  | { kind: 'ok'; area: LandingArea; workspaceId: string; roles: string[] }
  /** ownedId: süresi biten alanın sahibi buradan plan alabilir; askıdaysa null. */
  | { kind: 'closed'; isTeacher: boolean; workspaceName: string | null; ownedId?: string | null }
  | { kind: 'none' }
  | { kind: 'error' }

/** Kullanıcının etkin üyeliği olan çalışma alanları (değiştirici için). */
export type WorkspaceOption = { id: string; name: string; roles: string[] }

export type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  // İKİ AŞAMALI DOĞRULAMA: doğrulayıcı kurmuş hesap aal1'de kaldıkça panel
  // açılmaz (web /iki-asamali ile aynı kural, middleware eşdeğeri).
  | { status: 'mfa'; session: Session; factorId: string }
  | {
      status: 'signedIn'
      session: Session
      profile: { id: string; fullName: string | null }
      access: AccessState
      workspaces: WorkspaceOption[]
      /**
       * Platform yöneticisi mi (P8). Tek kaynak sunucudaki
       * is_platform_admin(): bayrak + iki aşamalı doğrulanmış oturum (177).
       * Yalnız arayüz yönlendirmesi; her yönetim RPC'si kendisi denetler.
       */
      isAdmin?: boolean
    }

type AuthContextValue = {
  state: AuthState
  signIn: (identifier: string, secret: string) => Promise<{ error?: string }>
  /** Öğretmen hesabı (config.signup açıksa). Doğrulama kapalıysa oturum da açılır. */
  signUp: (input: { fullName: string; email: string; password: string }) => Promise<{ error?: string; needsVerification?: boolean }>
  verifyMfa: (code: string) => Promise<{ error?: string }>
  switchWorkspace: (workspaceId: string) => Promise<void>
  signOut: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

type AccessRow = { workspace_id: string; workspace_name: string | null; role: string; blocked_reason: string | null }

/** Doğrulanması gereken TOTP doğrulayıcısı; gerekmiyorsa null. */
export async function pendingMfaFactor(): Promise<string | null> {
  const { data: aal, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (error) throw error
  if (!aal || aal.currentLevel === 'aal2' || aal.nextLevel !== 'aal2') return null
  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors()
  if (listError) throw listError
  return (factors?.totp ?? []).find(f => f.status === 'verified')?.id ?? null
}

async function workspaceOptions(memberships: WorkspaceMembership[]): Promise<WorkspaceOption[]> {
  const ids = [...new Set(memberships.map(m => m.workspaceId))]
  if (ids.length < 2) return ids.map(id => ({ id, name: '', roles: rolesInWorkspace(memberships, id) }))
  const { data } = await supabase.from('workspaces').select('id, name').in('id', ids)
  const names = new Map((data ?? []).map(w => [w.id as string, (w.name as string | null) ?? '']))
  return ids
    .map(id => ({ id, name: names.get(id) || 'Çalışma alanı', roles: rolesInWorkspace(memberships, id) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'tr'))
}

/** Sunucuya göre platform yöneticisi mi (aal2 ister). Hata: yönetici sayılmaz. */
async function platformAdmin(): Promise<boolean> {
  const { data, error } = await supabase.rpc('is_platform_admin')
  return !error && data === true
}

async function resolveAccess(session: Session): Promise<AuthState> {
  // Supabase sorguları hatada fırlatmaz, `error` döndürür; ağ hatası
  // "erişim yok" sanılmasın diye açıkça yükseltilir.
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, full_name, default_workspace_id')
    .eq('auth_user_id', session.user.id)
    .maybeSingle()
  if (profileError) throw profileError
  if (!profile) return { status: 'signedIn', session, profile: { id: '', fullName: null }, access: { kind: 'none' }, workspaces: [] }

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
  const base = {
    status: 'signedIn' as const,
    session,
    profile: { id: profile.id as string, fullName: (profile.full_name as string | null) ?? null },
    workspaces: await workspaceOptions(memberships),
    isAdmin: await platformAdmin(),
  }
  if (area && activeId) return { ...base, access: { kind: 'ok', area, workspaceId: activeId, roles } }

  // Askıya alınan ya da süresi dolan alan RLS gereği üyelerine görünmez;
  // durum bilgisini yalnız çağıranın kendi üyeliklerine bakan RPC verir.
  const { data, error: accessError } = await supabase.rpc('get_workspace_access_state')
  if (accessError) throw accessError
  const access = (data ?? []) as AccessRow[]
  if (access.length === 0) return { ...base, access: { kind: 'none' } }
  // Bireysel öğretmen aynı alanda hem sahip hem öğretmendir: sahip satırı öne.
  const row = access.find(r => r.role === 'owner') ?? access[0]
  return {
    ...base,
    access: {
      kind: 'closed',
      isTeacher: row.role === 'owner' || row.role === 'teacher',
      workspaceName: row.workspace_name,
      ownedId: row.role === 'owner' && ['trial_expired', 'license_expired'].includes(row.blocked_reason ?? '') ? row.workspace_id : null,
    },
  }
}

/**
 * ÇIKIŞ — her adım ayrı: ağ yokken push anahtarı ya da çıkış kaydı düşse de
 * bu cihazın oturumu MUTLAKA kapanır. Sıra: push anahtarı hesaptan ayrılır
 * (oturum hâlâ açık), sunucuya çıkış kaydı (O-04), yerel oturum, cihaz
 * tercihleri. Sorgu önbelleğini SIGNED_OUT olayı temizler (lib/query.tsx).
 */
export async function performSignOut(): Promise<void> {
  // Yönetici modu bir sonraki oturuma taşınmaz.
  adminMode.exit()
  try {
    await unregisterPush()
  } catch {
    // Anahtar sunucuda kalırsa ilk gönderimde DeviceNotRegistered ile temizlenir.
  }
  try {
    await api('/api/mobile/auth/logout', { method: 'POST', body: {}, auth: true })
  } catch {
    // Çıkış kaydı yazılamadı; yerel çıkış yine yapılır.
  }
  try {
    await supabase.auth.signOut({ scope: 'local' })
  } finally {
    await prefs.setActiveWorkspace(null).catch(() => {})
    await clearActivity()
    // Gönderilmemiş işlemler başka hesaba taşınmaz (çıkış ekranı önce uyarır).
    await clearOutbox().catch(() => {})
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })
  // Hareketsizlik denetimi için güncel panel (AppState dinleyicisi okur).
  const areaRef = useRef<string | null>(null)

  /** K-04: panelin süresi boyunca açılmadıysa oturumu kapatır; true = kapandı. */
  const expireIfInactive = useCallback(async (area: string | null): Promise<boolean> => {
    const limit = limitFor(area)
    if (limit === null) return false
    if (!isInactive(await lastActivity(), Date.now(), limit)) {
      await recordActivity()
      return false
    }
    await performSignOut()
    toast.error(t('session.expired'))
    return true
  }, [])

  const apply = useCallback(async (session: Session | null) => {
    if (!session) {
      areaRef.current = null
      setState({ status: 'signedOut' })
      return
    }
    try {
      const factorId = await pendingMfaFactor()
      if (factorId) {
        areaRef.current = null
        setState({ status: 'mfa', session, factorId })
        return
      }
      const next = await resolveAccess(session)
      // Yönetici oturumu en kısa süreye tabi (12 saat, K-04), öğretmen de olsa.
      const area =
        next.status !== 'signedIn' ? null : next.isAdmin ? 'admin' : next.access.kind === 'ok' ? next.access.area : null
      areaRef.current = area
      if (await expireIfInactive(area)) return
      setState(next)
      // İzin daha önce verildiyse anahtar bu hesaba bağlanır (istem yok).
      if (next.status === 'signedIn' && next.access.kind === 'ok') void registerPushIfPermitted()
    } catch {
      // Ağ hatası: oturum geçerli ama rol çözülemedi. "Erişim yok" demek
      // yanlış olurdu; ekran tekrar denemeyi sunar (refresh).
      setState({ status: 'signedIn', session, profile: { id: '', fullName: null }, access: { kind: 'error' }, workspaces: [] })
    }
  }, [expireIfInactive])

  // Ön plana dönüşte de denetlenir: uygulama haftalarca arka planda bellekte
  // kalmış olabilir. Süre dolmadıysa damga yenilenir.
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active' && areaRef.current) void expireIfInactive(areaRef.current)
    })
    return () => sub.remove()
  }, [expireIfInactive])

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => apply(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      // Belirteç yenilemesi rolü değiştirmez; yalnız giriş/çıkışta çözülür.
      // MFA_CHALLENGE_VERIFIED: oturum aal2'ye yükseldi → panel açılır.
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED' || event === 'MFA_CHALLENGE_VERIFIED')
        void apply(session)
    })
    return () => sub.subscription.unsubscribe()
  }, [apply])

  const signIn = useCallback(async (identifier: string, secret: string) => {
    const res = await api<{ session: { access_token: string; refresh_token: string } }>('/api/mobile/auth/login', {
      body: { identifier, secret },
    })
    if (!res.ok) return { error: res.error }
    // Yeni giriş etkinliktir: oturum başka yoldan düştüyse kalan eski damga
    // taze girişi hemen kapatmasın (setSession → SIGNED_IN → denetim).
    await recordActivity()
    const { error } = await supabase.auth.setSession(res.data.session)
    if (error) return { error: 'Oturum açılamadı; tekrar deneyin.' }
    return {}
  }, [])

  const signUp = useCallback(async (input: { fullName: string; email: string; password: string }) => {
    const res = await api<{ session?: { access_token: string; refresh_token: string }; needsVerification?: boolean }>('/api/mobile/auth/register', { body: input })
    if (!res.ok) return { error: res.error }
    if (!res.data.session) return { needsVerification: true }
    await recordActivity()
    const { error } = await supabase.auth.setSession(res.data.session)
    if (error) return { error: 'Hesabınız açıldı ama oturum başlatılamadı; giriş yapın.' }
    return {}
  }, [])

  const verifyMfa = useCallback(
    async (code: string) => {
      if (state.status !== 'mfa') return { error: 'Doğrulama gerekmiyor.' }
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: state.factorId, code })
      if (!error) return {}
      return { error: /rate|too many/i.test(error.message) ? 'Çok fazla deneme. Biraz bekleyip tekrar deneyin.' : 'Kod doğru değil ya da süresi geçti.' }
    },
    [state]
  )

  /** Çalışma alanını değiştirir: tercih kaydedilir, önbellek boşaltılıp rol yeniden çözülür. */
  const switchWorkspace = useCallback(
    async (workspaceId: string) => {
      await prefs.setActiveWorkspace(workspaceId)
      await clearQueryCache()
      const { data } = await supabase.auth.getSession()
      await apply(data.session)
    },
    [apply]
  )

  const signOut = useCallback(() => performSignOut(), [])

  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getSession()
    await apply(data.session)
  }, [apply])

  const value = useMemo(
    () => ({ state, signIn, signUp, verifyMfa, switchWorkspace, signOut, refresh }),
    [state, signIn, signUp, verifyMfa, switchWorkspace, signOut, refresh]
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth AuthProvider içinde kullanılmalı')
  return ctx
}
