import type { ReactNode } from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { space, useTheme } from '@/theme/tokens'

/** Ekranın altında duran düğmeler (`ScreenRoot` içinde, kaydırmanın altında). */
export function Footer({ children }: { children: ReactNode }) {
  const { c } = useTheme()
  const insets = useSafeAreaInsets()
  return <View style={[styles.footer, { borderTopColor: c.border, paddingBottom: space[3] + (Platform.OS === 'ios' ? insets.bottom : 0) }]}>{children}</View>
}

const styles = StyleSheet.create({
  footer: { gap: space[2], paddingHorizontal: space[5], paddingTop: space[3], borderTopWidth: StyleSheet.hairlineWidth },
})
