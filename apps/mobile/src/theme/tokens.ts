import { useColorScheme } from 'react-native'

// TASARIM TOKEN'LARI (docs/mobile-plan.md §5.1).
//
// Renkler web'in apps/web/app/globals.css oklch değerlerinden sRGB'ye
// çevrildi; apps/web/tests/mobile-tokens-parity.test.ts aynı dönüşümü
// yapıp karşılaştırır — web'de bir renk değişirse burası da değişmek
// zorunda. Kontrast AA (metin ≥ 4.5:1) aynı testte ölçülür.

export const colors = {
  light: {
    background: '#F9FAFB',
    foreground: '#13161D',
    card: '#FFFFFF',
    primary: '#B8430F',
    primaryForeground: '#FCFCFC',
    muted: '#F3F4F6',
    mutedForeground: '#5F636C',
    border: '#E3E5E9',
    destructive: '#C41945',
    success: '#14874E',
    warning: '#A36E09',
  },
  dark: {
    background: '#0C0D10',
    foreground: '#F0F2F4',
    card: '#141619',
    primary: '#F0834E',
    primaryForeground: '#0C0D10',
    muted: '#222428',
    mutedForeground: '#95989F',
    border: 'rgba(255,255,255,0.12)',
    destructive: '#EA6878',
    success: '#61B380',
    warning: '#D7A459',
  },
} as const

export type Scheme = keyof typeof colors
export type Palette = { [K in keyof (typeof colors)['light']]: string }

/** 4'lük ızgara. */
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32 } as const

/** Web'in --radius-* değerleri (rem × 16). */
export const radius = { sm: 4, md: 6, lg: 8, xl: 12 } as const

export const type = {
  caption: { fontSize: 12, lineHeight: 16 },
  small: { fontSize: 14, lineHeight: 20 },
  body: { fontSize: 16, lineHeight: 24 },
  lead: { fontSize: 18, lineHeight: 26 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '600' as const },
  heading: { fontSize: 28, lineHeight: 34, fontWeight: '700' as const },
  display: { fontSize: 34, lineHeight: 40, fontWeight: '700' as const },
} as const

/** Dokunma alanı alt sınırı (Apple 44 pt, Android 48 dp). */
export const MIN_TOUCH = 48

/** Dynamic Type: yazı büyür ama düzeni kıracak kadar değil. */
export const MAX_FONT_SCALE = 1.6

export function useTheme(): { scheme: Scheme; c: Palette } {
  const scheme: Scheme = useColorScheme() === 'dark' ? 'dark' : 'light'
  return { scheme, c: colors[scheme] }
}
