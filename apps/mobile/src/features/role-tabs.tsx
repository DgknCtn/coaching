import { Tabs } from 'expo-router'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import * as Haptics from 'expo-haptics'
import { useTheme } from '@/theme/tokens'

// ROL BAZLI ALT SEKMELER (docs/mobile-plan.md §5.2). Her rol yalnız
// kendi grubunu görür (kök yerleşimde Stack.Protected).

export type TabDef = { name: string; title: string; icon: SymbolViewProps['name']; hidden?: boolean }

export function RoleTabs({ tabs }: { tabs: TabDef[] }) {
  const { c } = useTheme()
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.mutedForeground,
        tabBarStyle: { backgroundColor: c.card, borderTopColor: c.border },
        tabBarLabelStyle: { fontSize: 11 },
        tabBarAllowFontScaling: true,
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

