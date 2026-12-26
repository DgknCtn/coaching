import { StyleSheet, View } from 'react-native'

import { useAuth } from '@/auth/session'
import { PlanScreen } from '@/features/purchase/plan-screen'
import { usePurchaseKey } from '@/lib/remote-config'
import { space } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Icon } from '@/ui/icon'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'

// ERİŞİM KAPALI / ÇALIŞMA ALANI YOK (docs/mobile-plan.md §4.1).
//
// NÖTR: öğrenci, veli ve sahip olmayan öğretmen satışla ilgili hiçbir şey
// görmez; web'e yönlendirme yok (Apple 3.1.1). Süresi biten alanın SAHİBİ
// mağaza satışı açıksa plan ekranını burada görür.
// apps/web/tests/mobile-store-copy.test.ts bu metinleri tarar.

export default function AccessScreen() {
  const { state, signOut, refresh } = useAuth()
  const storeOpen = !!usePurchaseKey()
  const access = state.status === 'signedIn' ? state.access : { kind: 'none' as const }

  if (access.kind === 'closed' && access.ownedId && storeOpen) {
    return (
      <Screen>
        <PlanScreen workspaceId={access.ownedId} onActive={() => void refresh()} />
        <Button label="Çıkış yap" variant="ghost" onPress={() => void signOut()} />
      </Screen>
    )
  }

  let title: string
  let body: string
  if (access.kind === 'closed') {
    title = access.isTeacher ? 'Bu çalışma alanına erişim şu an kapalı' : 'Çalışma alanına erişim şu an kapalı'
    body = access.isTeacher
      ? 'Verileriniz silinmedi ve korunuyor.'
      : 'Ayrıntı için öğretmeninizle görüşün. Verileriniz silinmedi.'
  } else if (access.kind === 'error') {
    title = 'Bilgileriniz yüklenemedi'
    body = 'İnternet bağlantınızı kontrol edip tekrar deneyin.'
  } else {
    title = 'Hesabınız bir çalışma alanına bağlı değil'
    body = 'Öğretmeninizle görüşün; giriş bilgilerinizi o verir.'
  }

  return (
    <Screen center>
      <View style={styles.block}>
        <Icon name={{ ios: 'lock', android: 'lock' }} size={40} color="mutedForeground" />
        <Text variant="heading" accessibilityRole="header">
          {title}
        </Text>
        {access.kind === 'closed' && access.workspaceName ? <Text variant="title">{access.workspaceName}</Text> : null}
        <Text tone="muted">{body}</Text>
        {access.kind === 'error' ? <Button label="Tekrar dene" onPress={() => void refresh()} /> : null}
        <Button label="Çıkış yap" variant="secondary" onPress={() => void signOut()} />
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({ block: { gap: space[4] } })
