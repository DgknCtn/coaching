import { router, type Href } from 'expo-router'
import { useAuth } from '@/auth/session'
import { TABS } from '@/features/panel-routes'
import { EmptyState } from '@/ui/empty-state'
import { ScreenRoot } from '@/ui/screen'

/** Bilinmeyen bağlantı (eski bildirim, eksik adres). Yönlendiricinin kendi sayfası İngilizce. */
export default function NotFound() {
  const { state } = useAuth()
  const area = state.status === 'signedIn' && state.access.kind === 'ok' ? state.access.area : null
  return (
    <ScreenRoot>
      <EmptyState
        icon={{ ios: 'questionmark.circle', android: 'help' }}
        title="Bu sayfa bulunamadı"
        description="Bağlantı eski ya da eksik olabilir."
        action={{ label: 'Ana sayfaya dön', onPress: () => router.replace((area ? `/${TABS[area][0].name}` : '/') as Href) }}
      />
    </ScreenRoot>
  )
}
