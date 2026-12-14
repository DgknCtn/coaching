import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { useTheme, type Palette } from '@/theme/tokens'

export type IconName = SymbolViewProps['name']

/** iOS'ta SF Symbols, Android'de Material Symbols (`{ ios, android }` adı). Süs ise ekran okuyucudan gizli. */
export function Icon({ name, size = 22, color, label }: { name: IconName; size?: number; color?: keyof Palette; label?: string }) {
  const { c } = useTheme()
  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={c[color ?? 'foreground']}
      accessibilityLabel={label}
      accessibilityElementsHidden={!label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
    />
  )
}
