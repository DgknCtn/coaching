import { useColorScheme } from 'react-native'
import { colors, type Palette, type Scheme } from '@iz/shared/design-tokens'

// Token'ların tek kaynağı packages/shared/design-tokens.ts (web ile eşlik
// testi orada). Burada yalnız tema kancası.
export { colors, MAX_FONT_SCALE, MIN_TOUCH, motion, radius, space, type } from '@iz/shared/design-tokens'
export type { Palette, Scheme, Tone } from '@iz/shared/design-tokens'

export function useTheme(): { scheme: Scheme; c: Palette } {
  const scheme: Scheme = useColorScheme() === 'dark' ? 'dark' : 'light'
  return { scheme, c: colors[scheme] }
}
