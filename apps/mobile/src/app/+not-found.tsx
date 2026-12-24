import { router, type Href } from 'expo-router'
import { useAuth, type AuthState } from '@/auth/session'
import { TABS } from '@/features/panel-routes'
import { adminPanelOpen, useAdminMode } from '@/lib/admin-mode'
import { useOnboarded } from '@/lib/onboarding'
import { EmptyState } from '@/ui/empty-state'
import { ScreenRoot } from '@/ui/screen'

/**
 * Kök yönlendiricide (_layout) o an AÇIK olan ilk ekran. Korumalı bir ekrana
 * `replace` sessizce reddedilir ve düğme hiçbir şey yapmaz.
 */
function homeRoute(state: AuthState, onboarded: boolean | null, adminModeOn: boolean): string {
  if (state.status === 'mfa') return '/iki-asamali'
  if (state.status !== 'signedIn') return onboarded ? '/giris' : '/'
  const area = state.access.kind === 'ok' ? state.access.area : null
  if (adminPanelOpen(!!state.isAdmin, area, adminModeOn)) return '/yonetim/panel'
  return area ? `/${TABS[area][0].name}` : '/erisim'
}

/** Bilinmeyen bağlantı (eski bildirim, eksik adres). Yönlendiricinin kendi sayfası İngilizce. */
export default function NotFound() {
  const { state } = useAuth()
  const onboarded = useOnboarded()
  const adminModeOn = useAdminMode()
  return (
    <ScreenRoot>
      <EmptyState
        icon={{ ios: 'questionmark.circle', android: 'help' }}
        title="Bu sayfa bulunamadı"
        description="Bağlantı eski ya da eksik olabilir."
        action={{ label: 'Ana sayfaya dön', onPress: () => router.replace(homeRoute(state, onboarded, adminModeOn) as Href) }}
      />
    </ScreenRoot>
  )
}
