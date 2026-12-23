import { useState, type ReactNode } from 'react'
import { Platform, useWindowDimensions } from 'react-native'
import { useIsFocused } from 'expo-router'
import { NativeTabs } from 'expo-router/native-tabs'
import * as Haptics from 'expo-haptics'

import { TABS, type Panel } from '@/features/panel-routes'
import { type, useTheme } from '@/theme/tokens'
import { InTabs } from '@/ui/screen'

// ROL BAZLI ALT SEKMELER (docs/mobil-ux-plan.md §10): işletim sisteminin
// kendi sekme çubuğu. Form ve ayrıntı ekranları sekme değildir, üstteki
// yığında açılır (features/role-stack).

/**
 * Sekme ilk kez açılınca kurulur, sonra bellekte kalır. Yerel çubuk bütün
 * ekranları açılışta kuruyor; bu olmasa uygulama açılırken beş sekmenin
 * sorguları birden giderdi.
 */
export function OnFirstFocus({ children }: { children: ReactNode }) {
  const focused = useIsFocused()
  const [seen, setSeen] = useState(focused)
  if (focused && !seen) setSeen(true)
  return seen ? <>{children}</> : null
}

// `screenLayout` gezinme çekirdeğinin seçeneği; NativeTabs çalışırken iletiyor
// ama tipinde yok (SDK 58). Kalkarsa sekmeler yalnız erken yüklenir.
const lazy = { screenLayout: ({ children }: { children: ReactNode }) => <OnFirstFocus>{children}</OnFirstFocus> } as object

// Android'de sekme adı büyük yazıda en çok bu kadar büyür: dört-beş sekmede
// daha büyüğü "Ödeme…" diye kesiliyor (%200 yazıda görüldü). iOS çubuğu adları
// hiç büyütmez, basılı tutunca büyük gösterir.
const LABEL_MAX_SCALE = 1.15

export function RoleTabs({ panel }: { panel: Panel }) {
  const { c } = useTheme()
  const { fontScale } = useWindowDimensions()
  const { fontFamily } = type.tab
  const fontSize = 12 * Math.min(1, LABEL_MAX_SCALE / fontScale)
  // iOS çubuğu sistemin camıdır: seçili renk dışında renk verilmez, yoksa
  // içeriğe göre açılıp koyulaşan yazı okunmaz olur. Android'de renklerin
  // tümü bizden (verilmezse Material'ın kendi paleti gelir) ve dört-beş
  // sekmede adlar yalnız 'labeled' ile hep görünür.
  const android =
    Platform.OS === 'android'
      ? ({
          backgroundColor: c.card,
          iconColor: { default: c.mutedForeground, selected: c.primary },
          labelStyle: { default: { color: c.mutedForeground, fontSize, fontFamily }, selected: { color: c.primary, fontSize, fontFamily } },
          indicatorColor: c.muted,
          rippleColor: c.muted,
          labelVisibilityMode: 'labeled',
        } as const)
      : null
  return (
    <InTabs value>
      <NativeTabs tintColor={c.primary} {...android} {...lazy} screenListeners={{ tabPress: () => void Haptics.selectionAsync() }}>
        {TABS[panel].map(t => (
          <NativeTabs.Trigger key={t.name} name={t.name}>
            <NativeTabs.Trigger.Icon sf={{ default: t.icon.ios, selected: t.icon.iosSelected }} md={t.icon.android} />
            <NativeTabs.Trigger.Label>{t.title}</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
        ))}
      </NativeTabs>
    </InTabs>
  )
}
