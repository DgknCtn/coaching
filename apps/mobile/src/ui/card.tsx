import type { ReactNode } from 'react'
import { Platform, StyleSheet, View, type ViewProps } from 'react-native'
import { radius, space, useTheme } from '@/theme/tokens'

/** Kart: yumuşak gölge (iOS) / elevation 1 (Android), ince kenar. */
export function Card({ children, style, padded = true, ...rest }: ViewProps & { children: ReactNode; padded?: boolean }) {
  const { c, scheme } = useTheme()
  return (
    <View
      style={[styles.card, padded ? styles.padded : styles.flush, { backgroundColor: c.card, borderColor: c.border }, scheme === 'light' && styles.shadow, style]}
      {...rest}
    >
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.xl, gap: space[3] },
  padded: { padding: space[4] },
  // Satır listesi: köşeler kırpılır (kaydırma eylemleri taşmasın), satırlar arası boşluk yok.
  flush: { overflow: 'hidden', gap: 0 },
  shadow: Platform.select({
    ios: { shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
    default: { elevation: 1 },
  }),
})
