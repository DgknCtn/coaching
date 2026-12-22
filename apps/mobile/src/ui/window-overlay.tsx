import type { ReactNode } from 'react'
import { Platform } from 'react-native'
import { FullWindowOverlay } from 'react-native-screens'

/**
 * Her şeyin üstüne çizer. iOS'ta alttan açılan ekran (form, `Sheet`) kök
 * görünümün ÜSTÜNDE ayrı bir katmandır: kökteki uygulama kilidi onun
 * arkasında kalır, bildirim balonu da görünmezdi. Android'de yığındaki
 * ekranlar kökün içindedir; ek katman gerekmez.
 */
export function WindowOverlay({ children, modal = false }: { children: ReactNode; modal?: boolean }) {
  if (Platform.OS !== 'ios') return <>{children}</>
  return <FullWindowOverlay unstable_accessibilityContainerViewIsModal={modal}>{children}</FullWindowOverlay>
}
