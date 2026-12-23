import { createContext, use } from 'react'
import { useColorScheme, type ViewStyle } from 'react-native'
import { brandColors, colors, radius, shadows, type, type BrandPalette, type Palette, type Scheme } from '@iz/shared/design-tokens'

// Token'ların tek kaynağı packages/shared/design-tokens.ts (web ile eşlik
// testi orada). Burada yalnız tema kancası.
export { colors, fonts, MAX_FONT_SCALE, MIN_TOUCH, motion, radius, shadows, space, subjectColors, type } from '@iz/shared/design-tokens'
export type { Palette, Scheme, Tone } from '@iz/shared/design-tokens'

/** Yazı kutusu: iOS satır yüksekliği verilen tek satırlık kutuda yazıyı aşağı iter. */
export const inputText = { ...type.body, lineHeight: undefined }

export type ThemeColors = Palette & BrandPalette

/**
 * Zemin rolden gelir (docs/mobil-ux-plan.md §3): öğrenci ve karşılama krem,
 * öğretmen, veli ve yönetim nötr. Rolün yerleşimi verir; kart, çizgi ve soluk
 * yüzey birlikte değişir, bileşenler ayrıca bir şey bilmez.
 */
export const SurfaceTone = createContext<'neutral' | 'warm'>('neutral')

const build = (scheme: Scheme, warm: boolean) => {
  const brand = brandColors[scheme]
  const c: ThemeColors = { ...colors[scheme], ...brand }
  if (warm) Object.assign(c, { background: brand.canvasWarm, card: brand.cardWarm, border: brand.borderWarm, muted: brand.mutedWarm })
  // Kartın yüzeyi: açıkta yumuşak gölge, koyuda zeminden bir ton açık renk.
  const surface: ViewStyle = {
    backgroundColor: c.card,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    boxShadow: scheme === 'light' ? shadows.card : undefined,
  }
  return { scheme, c, surface }
}

const THEMES = {
  neutral: { light: build('light', false), dark: build('dark', false) },
  warm: { light: build('light', true), dark: build('dark', true) },
}

export function useTheme(): { scheme: Scheme; c: ThemeColors; surface: ViewStyle } {
  return THEMES[use(SurfaceTone)][useColorScheme() === 'dark' ? 'dark' : 'light']
}
