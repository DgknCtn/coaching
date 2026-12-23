import { ActivityIndicator, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { useLargeText } from './action-row'
import { PressableScale } from './pressable-scale'
import { Text } from './text'

/** `onBrand`: dolu marka zemininde (FocusCard, Celebration) beyaz düğme. */
type Variant = 'primary' | 'secondary' | 'ghost' | 'destructive' | 'onBrand'

export function Button({
  label,
  variant = 'primary',
  loading = false,
  disabled,
  style,
  ...rest
}: Omit<PressableProps, 'children' | 'style'> & { label: string; variant?: Variant; loading?: boolean; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme()
  const bg = { primary: c.primary, secondary: c.muted, ghost: 'transparent', destructive: c.destructive, onBrand: c.celebrateForeground }[variant]
  const fg = { primary: c.primaryForeground, secondary: c.foreground, ghost: c.primary, destructive: c.primaryForeground, onBrand: c.celebrate }[variant]
  const off = disabled || loading
  // Büyük yazıda (P10d) yan boşluk daralır, etiket ortalanır: dar düğmede kelime bölünmesin.
  const large = useLargeText()
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: loading }}
      disabled={off}
      style={[styles.base, large && styles.large, { backgroundColor: bg, opacity: off ? 0.5 : 1 }, style]}
      {...rest}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text variant="body" style={{ color: fg, fontWeight: '600', textAlign: 'center' }}>{label}</Text>}
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  base: {
    minHeight: MIN_TOUCH,
    paddingHorizontal: space[5],
    borderRadius: radius.button,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  large: { paddingHorizontal: space[3], paddingVertical: space[2] },
})
