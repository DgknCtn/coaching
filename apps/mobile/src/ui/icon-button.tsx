import { StyleSheet } from 'react-native'
import { MIN_TOUCH, radius, useTheme, type ThemeColors } from '@/theme/tokens'
import { Icon, type IconName } from './icon'
import { PressableScale } from './pressable-scale'

/** Yalnız simgeden oluşan düğme. `label` görünmez, ekran okuyucu okur. `filled`: zemini olan, tek başına duran düğme. */
export function IconButton({ icon, label, onPress, disabled, filled = false, color = filled ? 'brandSurfaceForeground' : 'primary', size = 20 }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean; filled?: boolean; color?: keyof ThemeColors; size?: number }) {
  const { c } = useTheme()
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[styles.button, filled && { backgroundColor: c.brandSurface, borderRadius: radius.full }, disabled && { opacity: 0.4 }]}>
      <Icon name={icon} size={size} color={color} />
    </PressableScale>
  )
}

const styles = StyleSheet.create({ button: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' } })
