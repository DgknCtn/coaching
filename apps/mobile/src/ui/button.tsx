import { ActivityIndicator, Pressable, StyleSheet, type PressableProps } from 'react-native'
import { MIN_TOUCH, radius, space, useTheme } from '@/theme/tokens'
import { Text } from './text'

type Variant = 'primary' | 'secondary' | 'ghost' | 'destructive'

export function Button({
  label,
  variant = 'primary',
  loading = false,
  disabled,
  ...rest
}: Omit<PressableProps, 'children'> & { label: string; variant?: Variant; loading?: boolean }) {
  const { c } = useTheme()
  const bg = { primary: c.primary, secondary: c.muted, ghost: 'transparent', destructive: c.destructive }[variant]
  const fg = { primary: c.primaryForeground, secondary: c.foreground, ghost: c.primary, destructive: c.primaryForeground }[variant]
  const off = disabled || loading
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: loading }}
      disabled={off}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: bg, opacity: off ? 0.5 : pressed ? 0.85 : 1 },
        variant === 'secondary' && { borderWidth: StyleSheet.hairlineWidth, borderColor: c.border },
      ]}
      {...rest}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text variant="body" style={{ color: fg, fontWeight: '600' }}>{label}</Text>}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  base: {
    minHeight: MIN_TOUCH,
    paddingHorizontal: space[5],
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
