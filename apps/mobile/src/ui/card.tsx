import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewProps, type ViewStyle } from 'react-native'
import { space, useTheme } from '@/theme/tokens'

/**
 * Kart: kenarlıksız, yumuşak gölgeli yüzey. `onPress` verilirse bütünü
 * dokunulur; tam genişlikte olduğu için küçülmez, zemini koyulaşır.
 */
export function Card({
  children,
  style,
  padded = true,
  outline,
  onPress,
  ...rest
}: Omit<PressableProps, 'children' | 'style'> & {
  children: ReactNode
  style?: StyleProp<ViewStyle>
  /** false: satır listesi. Köşeler kırpılır (kaydırma eylemleri taşmasın), satır arası boşluk yok. */
  padded?: boolean
  /** Dikkat isteyen (kırmızı) ya da seçili (marka) kart. */
  outline?: 'destructive' | 'primary'
}) {
  const { c, surface } = useTheme()
  const base = [surface, padded ? styles.padded : styles.flush, outline && { borderWidth: 1.5, borderColor: c[outline] }]
  if (!onPress) {
    return (
      <View style={[base, style]} {...(rest as ViewProps)}>
        {children}
      </View>
    )
  }
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [base, pressed && { backgroundColor: c.muted }, style]} {...rest}>
      {children}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  padded: { padding: space[4], gap: space[3] },
  flush: { overflow: 'hidden' },
})
