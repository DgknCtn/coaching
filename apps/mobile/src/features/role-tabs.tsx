import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { Text } from 'react-native'
import { Tabs } from 'expo-router'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import * as Haptics from 'expo-haptics'
import { useTheme } from '@/theme/tokens'

// ROL BAZLI ALT SEKMELER (docs/mobile-plan.md §5.2). Her rol yalnız
// kendi grubunu görür (kök yerleşimde Stack.Protected).

export type TabDef = { name: string; title: string; icon: SymbolViewProps['name']; hidden?: boolean }

export const TAB_LABEL_MAX_SCALE = 1.15

/**
 * Gizli ekran odaktan çıkınca içeriği sıfırlanır. Sekmeler ekranları
 * bellekte tutar: kaydedip dönülen form (Hata ekle, Öğrenci ekle, Ödev
 * ver) yeniden açılınca önceki değerlerle geliyordu (simülatörde görüldü;
 * aynı kayıt iki kez girilebilirdi). Verilen PIN de ekranda kalmaz.
 */
export function ResetOnBlur({ navigation, children }: { navigation: { addListener: (e: 'blur', fn: () => void) => () => void }; children: ReactNode }) {
  const [generation, setGeneration] = useState(0)
  useEffect(() => navigation.addListener('blur', () => setGeneration(g => g + 1)), [navigation])
  return <Fragment key={generation}>{children}</Fragment>
}

export function RoleTabs({ tabs }: { tabs: TabDef[] }) {
  const { c } = useTheme()
  const hidden = new Set(tabs.filter(t => t.hidden).map(t => t.name))
  return (
    <Tabs
      screenLayout={({ children, route, navigation }) =>
        hidden.has(route.name) ? <ResetOnBlur navigation={navigation as never}>{children}</ResetOnBlur> : children
      }
      // Geri = geçmiş. Form ve ayrıntı ekranları gizli sekme olarak açılır;
      // varsayılan ('firstRoute') geri dönüşü hep Bugün'e götürüyordu
      // (öğrenciyi düzenleyip kaydeden öğretmen öğrenci sayfasına değil
      // Bugün'e düşüyordu; simülatörde görüldü).
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.mutedForeground,
        tabBarStyle: { backgroundColor: c.card, borderTopColor: c.border },
        // Sekme adı büyük yazıda en çok 1,15 kat büyür: beş sekmelik çubukta
        // daha büyüğü "H…", "Ö…" diye kesiliyordu (simülatörde en büyük
        // erişilebilirlik boyutunda görüldü). Ekran okuyucu tam adı
        // tabBarAccessibilityLabel'dan okur.
        tabBarLabel: ({ color, children }) => (
          <Text maxFontSizeMultiplier={TAB_LABEL_MAX_SCALE} numberOfLines={1} style={{ fontSize: 11, color }}>
            {children}
          </Text>
        ),
        sceneStyle: { backgroundColor: c.background },
      }}
      screenListeners={{ tabPress: () => void Haptics.selectionAsync() }}
    >
      {tabs.map(t => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            // Gizli ekran (form, tekrar): sekme çubuğunda görünmez, sekme
            // içinden açılır.
            href: t.hidden ? null : undefined,
            title: t.title,
            tabBarAccessibilityLabel: t.title,
            tabBarIcon: ({ color, size }) => <SymbolView name={t.icon} size={size} tintColor={color} />,
          }}
        />
      ))}
    </Tabs>
  )
}

