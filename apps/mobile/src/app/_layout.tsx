import { useEffect, useMemo } from 'react'
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router'
import * as Notifications from 'expo-notifications'
import { StatusBar } from 'expo-status-bar'
import * as SplashScreen from 'expo-splash-screen'
import { GestureHandlerRootView } from 'react-native-gesture-handler'

import { AuthProvider, useAuth } from '@/auth/session'
import { BiometricLock } from '@/features/biometric-lock'
import { VersionGate } from '@/features/version-gate'
import { useOnboarded } from '@/lib/onboarding'
import { openRoute } from '@/lib/open-route'
import { routeFromAction, routeFromNotification } from '@/lib/push'
import { QueryProvider } from '@/lib/query'
import { useBadgeSync } from '@/features/inbox'
import { SurfaceTone, useTheme } from '@/theme/tokens'
import { ToastHost } from '@/ui/toast'
import { adminPanelOpen, useAdminMode } from '@/lib/admin-mode'
import { ErrorScreen } from '@/features/error-screen'
import { useHeaderOptions } from '@/features/role-stack'
import { Sentry, initSentry, sentryEnabled } from '@/lib/sentry'

// Hata izleme açılışta, ilk ekrandan önce (DSN yoksa hiçbir şey yapmaz).
initSentry()

void SplashScreen.preventAutoHideAsync()

// KÖK YERLEŞİM. Hangi rotaların görünür olduğunu durum belirler
// (Stack.Protected): tanıtım → giriş → erişim → rolün paneli. Bir rol
// başka bir rolün grubunu hiç görmez; bu yalnız arayüz kuralıdır, veriyi
// RLS korur.
function RootNavigator() {
  const { state } = useAuth()
  const onboarded = useOnboarded()
  const adminModeOn = useAdminMode()

  const ready = onboarded !== null && state.status !== 'loading'
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync()
  }, [ready])

  // Bildirime dokununca ilgili ekran. Ayrıntı ekran açılınca RLS altında
  // okunur; bildirimdeki yol yalnız uygulama içi biçimdeyse izlenir.
  const area = state.status === 'signedIn' && state.access.kind === 'ok' ? state.access.area : null
  const last = Notifications.useLastNotificationResponse()
  // Simge rozeti = sunucudaki okunmamış bildirim sayısı (194).
  useBadgeSync()
  useEffect(() => {
    if (!area || !last) return
    // Eylem düğmesi (P6e) kendi ekranına, düz dokunuş bildirimin yoluna gider.
    const route = routeFromAction(last.actionIdentifier) ?? routeFromNotification(last.notification.request.content.data)
    if (route) openRoute(route, area)
  }, [area, last])
  if (!ready) return null

  const signedIn = state.status === 'signedIn'
  const mfa = state.status === 'mfa'
  const isAdmin = state.status === 'signedIn' && !!state.isAdmin
  // Yönetici paneli: yalnız yöneticiyse her zaman, öğretmen de olan yönetici
  // "Yönetici paneli"ne geçince (lib/admin-mode). İki bölüm aynı anda açık
  // kalmaz: yönlendirici girişte rastgele birini seçmesin.
  const adminOpen = adminPanelOpen(isAdmin, area, adminModeOn)
  const warm = area === 'student' || (!signedIn && !mfa)

  return (
    <SurfaceTone value={warm ? 'warm' : 'neutral'}>
      <Screens signedIn={signedIn} mfa={mfa} isAdmin={isAdmin} adminOpen={adminOpen} area={area} onboarded={!!onboarded} />
    </SurfaceTone>
  )
}

function Screens({ signedIn, mfa, isAdmin, adminOpen, area, onboarded }: { signedIn: boolean; mfa: boolean; isAdmin: boolean; adminOpen: boolean; area: string | null; onboarded: boolean }) {
  const { scheme, c } = useTheme()
  // Gezinmenin kendi zemini de temadan: verilmezse koyu temada geçiş
  // anında beyaz parlıyor.
  const navTheme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme
    return { ...base, colors: { ...base.colors, primary: c.primary, background: c.background, card: c.card, text: c.foreground, border: c.border } }
  }, [scheme, c])
  const header = useHeaderOptions()

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}>
        <Stack.Protected guard={!signedIn && !mfa && !onboarded}>
          <Stack.Screen name="(onboarding)" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn && !mfa && onboarded}>
          <Stack.Screen name="giris" />
          <Stack.Screen name="kayit" options={{ ...header, headerShown: true, title: 'Hesap aç' }} />
          <Stack.Screen name="sifremi-unuttum" options={{ ...header, headerShown: true, title: 'Şifremi unuttum' }} />
        </Stack.Protected>
        <Stack.Protected guard={mfa}>
          <Stack.Screen name="iki-asamali" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !area && !isAdmin}>
          <Stack.Screen name="erisim" />
        </Stack.Protected>
        <Stack.Protected guard={adminOpen}>
          <Stack.Screen name="yonetim" />
        </Stack.Protected>
        <Stack.Protected guard={area === 'teacher' && !adminOpen}>
          <Stack.Screen name="(teacher)" />
        </Stack.Protected>
        <Stack.Protected guard={area === 'student' && !adminOpen}>
          <Stack.Screen name="(student)" />
        </Stack.Protected>
        <Stack.Protected guard={area === 'parent' && !adminOpen}>
          <Stack.Screen name="(parent)" />
        </Stack.Protected>
        {/* Bileşen galerisi yalnız geliştirme derlemesinde (iz://dev-ui) ve
            yalnız bir panele girilmişken. Koruma değişince yönlendirici açık
            ilk ekrana geçer; galeri her durumda açık olsaydı iki aşamalı
            doğrulama ve erişim ekranlarının yerine galeri açılıyordu
            (simülatörde görüldü). */}
        <Stack.Protected guard={__DEV__ && !!area}>
          <Stack.Screen name="dev-ui" options={{ presentation: 'modal' }} />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  )
}

// Bir ekran çökerse genel hata ekranı (features/error-screen.tsx).
export const ErrorBoundary = ErrorScreen

function RootLayout() {
  // Kaydırma eylemleri (ui/swipeable-row) için hareket kökü.
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <VersionGate>
        <AuthProvider>
          <QueryProvider>
            <BiometricLock>
              <RootNavigator />
              <ToastHost />
            </BiometricLock>
          </QueryProvider>
        </AuthProvider>
      </VersionGate>
    </GestureHandlerRootView>
  )
}

// Sentry kapalıyken kök bileşen sarılmaz; davranış hesap açılmadan önceki gibi.
export default sentryEnabled ? Sentry.wrap(RootLayout) : RootLayout
