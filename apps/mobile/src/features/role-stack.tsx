import { Platform } from 'react-native'
import { Stack, router } from 'expo-router'
import type { NativeStackNavigationOptions } from 'expo-router/native-stack'
import { getFocusedRouteNameFromRoute, useNavigationState } from 'expo-router/react-navigation'

import { DETAILS, TABS, type Panel } from '@/features/panel-routes'
import { type, useTheme } from '@/theme/tokens'
import { GLASS_HEADER } from '@/ui/screen'

// ROLÜN YIĞINI (docs/mobil-ux-plan.md §10): altta sekmeler, üstünde ayrıntı
// ve form ekranları. Başlık, geri düğmesi ve kenardan geri kaydırma yereldir;
// ekranlar kendi "Geri" satırını yazmaz. Yığından çıkan ekran silinir:
// kaydedilen form yeniden açılınca boş gelir.

// iOS'ta alttan açılan ekran. Sistem buna geri düğmesi koymaz, kapatanı biz
// koyarız. Android'de form da normal ekrandır, sistem geri oku yeter.
const sheet = (close: string): NativeStackNavigationOptions => ({
  presentation: 'modal',
  unstable_headerLeftItems: () => [{ type: 'button', label: close, onPress: () => router.back() }],
})
const FORM = sheet('Vazgeç')
const ABOVE_FORM = sheet('Kapat')

/** Yerel başlığın görünümü; girişten önceki ayrıntı (Şifremi unuttum) da bunu kullanır. */
export function useHeaderOptions(): NativeStackNavigationOptions {
  const { c } = useTheme()
  return {
    contentStyle: { backgroundColor: c.background },
    headerTintColor: c.primary,
    headerTitleStyle: { color: c.foreground, fontFamily: type.title.fontFamily, fontWeight: type.title.fontWeight },
    headerShadowVisible: false,
    // iOS 26+ başlığı cam: zemin rengi verilirse cam kaybolur.
    headerStyle: GLASS_HEADER ? undefined : { backgroundColor: c.background },
    headerBackButtonDisplayMode: 'minimal',
  }
}

/**
 * Form açıkken dokunulan bildirimin ekranı da alttan açılır (iOS alttan açılan
 * ekranın üstüne yandan açmaz); "Kapat" yarım forma döner.
 */
function CloseAboveForm({ panel, routeKey }: { panel: Panel; routeKey: string }) {
  const aboveForm = useNavigationState(({ routes }) =>
    routes.slice(0, routes.findIndex(r => r.key === routeKey)).some(r => DETAILS[panel].some(d => d.form && d.name === r.name)),
  )
  return aboveForm ? <Stack.Screen options={ABOVE_FORM} /> : null
}

export function RoleStack({ panel }: { panel: Panel }) {
  const tabs = TABS[panel]
  return (
    <Stack
      screenOptions={useHeaderOptions()}
      screenLayout={({ route, children }) => (
        <>
          {Platform.OS === 'ios' && <CloseAboveForm panel={panel} routeKey={route.key} />}
          {children}
        </>
      )}>
      <Stack.Screen
        // Grubun adı her rolde farklıdır: aynı olsaydı yönlendirici, iki rolde
        // de bulunan yolu (/kitaplar, /hesap) öbür rolün ekranı sanıp
        // açmazdı (tests/role-paths.test.tsx).
        name={`(${panel}-tabs)`}
        options={({ route }) => ({
          headerShown: false,
          // Geri düğmesini ekran okuyucu bu adla okur, basılı tutunca da bu ad çıkar.
          title: tabs.find(t => t.name === getFocusedRouteNameFromRoute(route))?.title ?? tabs[0].title,
        })}
      />
      {DETAILS[panel].map(d => (
        <Stack.Screen key={d.name} name={d.name} options={{ title: d.title, ...(d.form && Platform.OS === 'ios' ? FORM : null) }} />
      ))}
    </Stack>
  )
}
