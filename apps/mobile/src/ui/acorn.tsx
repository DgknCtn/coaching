import Svg, { Path } from 'react-native-svg'
import { useTheme } from '@/theme/tokens'

/**
 * Palamut: gönderilen her çalışma bir tane (docs/mobil-ux-plan.md §3).
 * Harcanmaz, yarıştırılmaz. Süstür; sayısı yanında yazılır.
 */
export function Acorn({ size = 24 }: { size?: number }) {
  const { c } = useTheme()
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d="M5.6 10.4h12.8c.2 5.6-3 9.7-6.4 11.8-3.4-2.1-6.6-6.2-6.4-11.8Z" fill={c.acorn} />
      <Path d="M12 5.4c0-1.5.5-2.6 1.6-3.4" stroke={c.acornCap} strokeWidth={2} strokeLinecap="round" fill="none" />
      <Path d="M4.6 11.6c-.8 0-1.4-.7-1.3-1.5C3.8 6.8 7.5 4.5 12 4.5s8.2 2.3 8.7 5.6c.1.8-.5 1.5-1.3 1.5Z" fill={c.acornCap} />
    </Svg>
  )
}
