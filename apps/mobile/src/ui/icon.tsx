import { Platform, useWindowDimensions } from 'react-native'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { useTheme, type ThemeColors } from '@/theme/tokens'

export type IconName = SymbolViewProps['name']

/** iOS'ta SF Symbols, Android'de Material Symbols (`{ ios, android }` adı). Süs ise ekran okuyucudan gizli. */
export function Icon({ name, size = 22, color, label }: { name: IconName; size?: number; color?: keyof ThemeColors; label?: string }) {
  const { c } = useTheme()
  const { fontScale } = useWindowDimensions()
  return (
    <SymbolView
      name={name}
      // Android simgeyi yazı olarak çizer: yazı ölçeğiyle büyür ama kutusu
      // büyümez, %200 yazıda simge kutudan taşıyordu.
      size={Platform.OS === 'android' ? size / fontScale : size}
      style={{ width: size, height: size }}
      tintColor={c[color ?? 'foreground']}
      accessibilityLabel={label}
      accessibilityElementsHidden={!label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
    />
  )
}

const ARROWS = {
  left: { ios: 'chevron.left', android: 'chevron_left' },
  right: { ios: 'chevron.right', android: 'chevron_right' },
  up: { ios: 'chevron.up', android: 'expand_less' },
  down: { ios: 'chevron.down', android: 'expand_more' },
  /** Uygulama dışında (tarayıcıda) açılır. */
  out: { ios: 'arrow.up.right', android: 'open_in_new' },
} satisfies Record<string, IconName>

/** Satır sonu ve aç/kapat oku. Ok işareti harfle yazılmaz: yazı tipinde küçük ve kaymış çıkıyor. */
export function Arrow({ to }: { to: keyof typeof ARROWS }) {
  return <Icon name={ARROWS[to]} size={16} color="mutedForeground" />
}
