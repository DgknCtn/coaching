import { useEffect, useState, useSyncExternalStore } from 'react'
import { Alert, Pressable, StyleSheet } from 'react-native'
import * as Application from 'expo-application'
import * as WebBrowser from 'expo-web-browser'
import { router } from 'expo-router'

import { useAuth } from '@/auth/session'
import { biometricAvailable, confirmBiometric } from '@/features/biometric-lock'
import { SITE_URL } from '@/lib/env'
import { outbox } from '@/lib/outbox-store'
import { unreadCount, useInbox } from '@/features/inbox'
import { prefs } from '@/lib/prefs'
import { MIN_TOUCH, space } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Icon } from '@/ui/icon'
import { IconPicker } from '@/features/icon-picker'
import { ListGroup } from '@/ui/list-group'
import { ListRow } from '@/ui/list-row'
import { Screen } from '@/ui/screen'
import { Switch } from '@/ui/switch'
import { Text } from '@/ui/text'
import { toast } from '@/ui/toast'
import { useTone } from '@/i18n/tone'

// HESAP / PROFİL — üç rolde ortak. Hukuki bağlantılar sistem tarayıcısında
// (WebView yok, Apple 4.2). Satışla ilgili sayfalar (iade, mesafeli satış)
// bilinçli olarak YOK (3.1.1). Hesap silme F7'de (5.1.1(v)).

const ROLE_LABEL = { teacher: 'Öğretmen', student: 'Öğrenci', parent: 'Veli' } as const

export function AccountScreen() {
  const { state, signOut, switchWorkspace } = useAuth()
  const [bioAvailable, setBioAvailable] = useState(false)
  const [bioOn, setBioOn] = useState(false)
  const [busy, setBusy] = useState(false)
  const t = useTone()
  const pendingOps = useSyncExternalStore(outbox.subscribe, outbox.snapshot).ops.length
  const unread = unreadCount(useInbox().data)

  useEffect(() => {
    void biometricAvailable().then(setBioAvailable)
    void prefs.biometricLock().then(setBioOn)
  }, [])

  if (state.status !== 'signedIn') return null
  const area = state.access.kind === 'ok' ? state.access.area : null
  // Sahip çalışma alanı silme talebini Daha › Hesap ve veri'den açar.
  const canSelfDelete = state.access.kind === 'ok' && !state.access.roles.includes('owner')

  async function replayTour(role: 'student' | 'teacher') {
    await (role === 'student' ? prefs.setTipsSeen(false) : prefs.setSetupHidden(false))
    await prefs.setWelcomeSeen(false)
    toast.success(role === 'student' ? 'İpuçları Haftam\'da tekrar gösterilecek.' : 'Kurulum listesi Bugün\'de tekrar gösterilecek.')
  }

  async function toggleBiometric(next: boolean) {
    // Açarken önce bir kez doğrulanır: kilidi kuran gerçekten cihaz sahibi.
    if (next && !(await confirmBiometric('Biyometrik kilidi açmak için doğrulayın'))) return
    await prefs.setBiometricLock(next)
    setBioOn(next)
  }

  const legal = (label: string, path: string) => <ListRow role="link" title={label} arrow="out" onPress={() => void WebBrowser.openBrowserAsync(`${SITE_URL}${path}`)} />

  return (
    <Screen>
      <Text variant="heading" accessibilityRole="header">
        {state.profile.fullName ?? 'Hesabım'}
      </Text>
      {area ? <Text tone="muted">{ROLE_LABEL[area]}</Text> : null}

      {state.workspaces.length > 1 ? (
        // Birden çok çalışma alanı (iki koçla çalışan öğrenci, iki kurumda öğretmen).
        // Değişince önbellek boşaltılır; başka alanın verisi ekranda kalmaz.
        <ListGroup title="Çalışma alanı">
          {state.workspaces.map(w => {
            const active = state.access.kind === 'ok' && state.access.workspaceId === w.id
            return (
              <Pressable
                key={w.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                disabled={active || busy}
                onPress={async () => {
                  setBusy(true)
                  await switchWorkspace(w.id)
                  setBusy(false)
                }}
                style={styles.row}
              >
                <Text style={[styles.flex, active && { fontWeight: '700' }]}>{w.name}</Text>
                {active ? <Icon name={{ ios: 'checkmark', android: 'check' }} size={18} color="primary" /> : null}
              </Pressable>
            )
          })}
        </ListGroup>
      ) : null}

      {area ? (
        <ListGroup>
          {/* Öğrencide Bildirimler "Ben" sayfasında. */}
          {area === 'student' ? null : (
            <ListRow
              role="link"
              title={unread ? `Bildirimler (${unread} yeni)` : 'Bildirimler'}
              subtitle={t('Gelen bildirimler ve hangi durumlarda bildirim alacağınız.', 'Gelen bildirimler ve hangi durumlarda bildirim alacağın.')}
              onPress={() => router.push('/bildirimler' as never)}
            />
          )}
          {area === 'parent' ? null : <ListRow title={area === 'student' ? 'İpuçlarını tekrar göster' : 'Kurulum listesini tekrar göster'} arrow={null} onPress={() => void replayTour(area)} />}
        </ListGroup>
      ) : null}

      <IconPicker />

      <ListGroup title="Güvenlik">
        <ListRow
          title="Biyometrik kilit"
          subtitle={bioAvailable ? 'Uygulamayı açarken Face ID ya da parmak izi istenir.' : 'Bu cihazda biyometrik doğrulama kurulu değil.'}
          trailing={<Switch accessibilityLabel="Biyometrik kilit" value={bioOn} disabled={!bioAvailable} onValueChange={v => void toggleBiometric(v)} />}
        />
        {canSelfDelete ? (
          <ListRow
            role="link"
            tone="destructive"
            title="Hesabımı sil"
            subtitle={t('Hesabınızın ve verinizin silinmesini talep edin.', 'Hesabının ve verinin silinmesini talep et.')}
            onPress={() => router.push('/hesabimi-sil' as never)}
          />
        ) : null}
      </ListGroup>

      <ListGroup title="Hukuki">
        {legal('Gizlilik ve KVKK Aydınlatma Metni', '/gizlilik')}
        {legal('Kullanım Koşulları', '/kosullar')}
      </ListGroup>

      <Button
        label="Çıkış yap"
        variant="secondary"
        loading={busy}
        onPress={() => {
          const go = async () => {
            setBusy(true)
            await signOut()
            setBusy(false)
          }
          // Çevrimdışı kuyruk çıkışta silinir: önce açıkça sorulur.
          if (!pendingOps) return void go()
          Alert.alert(
            'Gönderilmemiş işlemler var',
            `${pendingOps} işlem henüz internete gönderilmedi. Çıkış yaparsan silinecek. İnternete bağlanıp birkaç saniye beklemen önerilir.`,
            [
              { text: 'Vazgeç', style: 'cancel' },
              { text: 'Yine de çık', style: 'destructive', onPress: () => void go() },
            ]
          )
        }}
      />
      <Text variant="caption" tone="muted" style={styles.center}>
        İZ {Application.nativeApplicationVersion ?? ''} ({Application.nativeBuildVersion ?? ''})
      </Text>
    </Screen>
  )
}

const styles = StyleSheet.create({
  row: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[2], paddingHorizontal: space[4] },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
})
