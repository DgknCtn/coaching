import { useEffect, useState, useSyncExternalStore } from 'react'
import { Alert, Pressable, StyleSheet, Switch, View } from 'react-native'
import * as Application from 'expo-application'
import * as WebBrowser from 'expo-web-browser'
import { router } from 'expo-router'

import { useAuth } from '@/auth/session'
import { biometricAvailable, confirmBiometric } from '@/features/biometric-lock'
import { SITE_URL } from '@/lib/env'
import { outbox } from '@/lib/outbox-store'
import { unreadCount, useInbox } from '@/features/inbox'
import { prefs } from '@/lib/prefs'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Button } from '@/ui/button'
import { Screen } from '@/ui/screen'
import { Text } from '@/ui/text'
import { BackLink } from '@/ui/back-link'
import { toast } from '@/ui/toast'
import { useTone } from '@/i18n/tone'

// HESAP / PROFİL — üç rolde ortak. Hukuki bağlantılar sistem tarayıcısında
// (WebView yok, Apple 4.2). Satışla ilgili sayfalar (iade, mesafeli satış)
// bilinçli olarak YOK (3.1.1). Hesap silme F7'de (5.1.1(v)).

const ROLE_LABEL = { teacher: 'Öğretmen', student: 'Öğrenci', parent: 'Veli' } as const

export function AccountScreen() {
  const { state, signOut, switchWorkspace } = useAuth()
  const { c } = useTheme()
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

  async function toggleBiometric(next: boolean) {
    // Açarken önce bir kez doğrulanır: kilidi kuran gerçekten cihaz sahibi.
    if (next && !(await confirmBiometric('Biyometrik kilidi açmak için doğrulayın'))) return
    await prefs.setBiometricLock(next)
    setBioOn(next)
  }

  const link = (label: string, path: string) => (
    <Pressable
      key={path}
      accessibilityRole="link"
      onPress={() => void WebBrowser.openBrowserAsync(`${SITE_URL}${path}`)}
      style={[styles.row, { borderColor: c.border }]}
    >
      <Text>{label}</Text>
      <Text tone="muted">›</Text>
    </Pressable>
  )

  return (
    <Screen>
      <BackLink />
      <Text variant="heading" accessibilityRole="header">
        {state.profile.fullName ?? 'Hesabım'}
      </Text>
      {area ? <Text tone="muted">{ROLE_LABEL[area]}</Text> : null}

      {state.workspaces.length > 1 ? (
        // Birden çok çalışma alanı (iki koçla çalışan öğrenci, iki kurumda öğretmen).
        // Değişince önbellek boşaltılır; başka alanın verisi ekranda kalmaz.
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <Text variant="small" tone="muted" style={styles.section}>
            ÇALIŞMA ALANI
          </Text>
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
                style={[styles.row, { borderColor: c.border }]}
              >
                <Text style={[styles.flex, active && { fontWeight: '700' }]}>{w.name}</Text>
                {active ? <Text tone="primary">✓</Text> : null}
              </Pressable>
            )
          })}
        </View>
      ) : null}

      <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
        <Text variant="small" tone="muted" style={styles.section}>
          GÜVENLİK
        </Text>
        <View style={[styles.row, { borderColor: c.border }]}>
          <View style={styles.flex}>
            <Text>Biyometrik kilit</Text>
            <Text variant="small" tone="muted">
              {bioAvailable ? 'Uygulamayı açarken Face ID ya da parmak izi istenir.' : 'Bu cihazda biyometrik doğrulama kurulu değil.'}
            </Text>
          </View>
          <Switch
            accessibilityLabel="Biyometrik kilit"
            value={bioOn}
            disabled={!bioAvailable}
            onValueChange={v => void toggleBiometric(v)}
            trackColor={{ true: c.primary }}
          />
        </View>
        {canSelfDelete ? (
          <Pressable accessibilityRole="link" onPress={() => router.push('/hesabimi-sil' as never)} style={[styles.row, { borderColor: c.border }]}>
            <View style={styles.flex}>
              <Text style={{ color: c.destructive }}>Hesabımı sil</Text>
              <Text variant="small" tone="muted">
                {t('Hesabınızın ve verinizin silinmesini talep edin.', 'Hesabının ve verinin silinmesini talep et.')}
              </Text>
            </View>
            <Text tone="muted">›</Text>
          </Pressable>
        ) : null}
        {area ? (
          <Pressable accessibilityRole="link" onPress={() => router.push('/bildirimler' as never)} style={[styles.row, { borderColor: c.border }]}>
            <View style={styles.flex}>
              <Text>{unread ? `Bildirimler (${unread} yeni)` : 'Bildirimler'}</Text>
              <Text variant="small" tone="muted">
                {t('Gelen bildirimler ve hangi durumlarda bildirim alacağınız.', 'Gelen bildirimler ve hangi durumlarda bildirim alacağın.')}
              </Text>
            </View>
            <Text tone="muted">›</Text>
          </Pressable>
        ) : null}
      </View>

      {area === 'student' || area === 'teacher' ? (
        <Pressable
          accessibilityRole="button"
          onPress={async () => {
            await (area === 'student' ? prefs.setTipsSeen(false) : prefs.setSetupHidden(false))
            await prefs.setWelcomeSeen(false)
            toast.success(area === 'student' ? 'İpuçları Haftam\'da tekrar gösterilecek.' : 'Kurulum listesi Bugün\'de tekrar gösterilecek.')
          }}
          style={[styles.card, styles.row, { backgroundColor: c.card, borderColor: c.border }]}
        >
          <Text>{area === 'student' ? 'İpuçlarını tekrar göster' : 'Kurulum listesini tekrar göster'}</Text>
          <Text tone="muted">›</Text>
        </Pressable>
      ) : null}

      <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
        <Text variant="small" tone="muted" style={styles.section}>
          HUKUKİ
        </Text>
        {link('Gizlilik ve KVKK Aydınlatma Metni', '/gizlilik')}
        {link('Kullanım Koşulları', '/kosullar')}
      </View>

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
  card: { borderWidth: 1, borderRadius: radius.xl, paddingHorizontal: space[4], paddingVertical: space[2] },
  section: { letterSpacing: 0.8, paddingTop: space[2] },
  row: {
    minHeight: MIN_TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[3],
    paddingVertical: space[2],
  },
  flex: { flex: 1, gap: space[1] },
  center: { textAlign: 'center' },
})
