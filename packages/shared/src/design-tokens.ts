// TASARIM TOKEN'LARI — TEK KAYNAK (mobile-app-plan §2.1, P1).
//
// Renkler web'in apps/web/app/globals.css oklch değerlerinden sRGB'ye
// çevrildi; apps/web/tests/mobile-tokens-parity.test.ts aynı dönüşümü
// yapıp karşılaştırır — web'de bir renk değişirse burası da değişmek
// zorunda. Kontrast AA (metin ≥ 4.5:1) aynı testte ölçülür.
//
// Adlar web ile aynı: `*Foreground` durum renklerinde "açık zemin
// (`*Subtle`) üstündeki metin" demektir; `primaryForeground` ise birincil
// düğme üstündeki metin. Telefona gider: saf veri, sır ve platform kodu yok.

export const colors = {
  light: {
    background: '#F9FAFB',
    foreground: '#13161D',
    card: '#FFFFFF',
    primary: '#B8430F',
    primaryForeground: '#FCFCFC',
    secondary: '#F1F2F5',
    muted: '#F3F4F6',
    mutedForeground: '#5F636C',
    border: '#E3E5E9',
    destructive: '#C41945',
    destructiveForeground: '#9D0031',
    destructiveSubtle: '#FFF1F1',
    success: '#14874E',
    successForeground: '#036639',
    successSubtle: '#EAF8EE',
    warning: '#A36E09',
    warningForeground: '#7B5100',
    warningSubtle: '#FFF5E0',
    info: '#1479B0',
    infoForeground: '#085B87',
    infoSubtle: '#E9F7FF',
  },
  dark: {
    background: '#0C0D10',
    foreground: '#F0F2F4',
    card: '#141619',
    primary: '#F0834E',
    primaryForeground: '#0C0D10',
    secondary: '#222428',
    muted: '#222428',
    mutedForeground: '#95989F',
    border: 'rgba(255,255,255,0.12)',
    destructive: '#EA6878',
    destructiveForeground: '#FF939D',
    destructiveSubtle: '#421B1F',
    success: '#61B380',
    successForeground: '#88D1A2',
    successSubtle: '#0C2B19',
    warning: '#D7A459',
    warningForeground: '#EFC37E',
    warningSubtle: '#352206',
    info: '#60A7D6',
    infoForeground: '#87C6F2',
    infoSubtle: '#08273A',
  },
} as const

export type Scheme = keyof typeof colors
export type Palette = { [K in keyof (typeof colors)['light']]: string }
export type Tone = 'destructive' | 'success' | 'warning' | 'info'

/** 4'lük ızgara. */
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32 } as const

/** Web'in --radius-* değerleri (rem × 16); `sheet` alt sayfanın üst köşeleri. */
export const radius = { sm: 4, md: 6, lg: 8, xl: 12, sheet: 20, full: 999 } as const

export const type = {
  caption: { fontSize: 12, lineHeight: 16 },
  footnote: { fontSize: 13, lineHeight: 18 },
  small: { fontSize: 14, lineHeight: 20 },
  callout: { fontSize: 15, lineHeight: 22 },
  body: { fontSize: 16, lineHeight: 24 },
  lead: { fontSize: 18, lineHeight: 26 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '600' as const },
  heading: { fontSize: 28, lineHeight: 34, fontWeight: '700' as const },
  display: { fontSize: 34, lineHeight: 40, fontWeight: '700' as const },
} as const

/** Hareket süreleri (ms). "Hareketi azalt" açıkken yalnız opaklık, `fast`. */
export const motion = { fast: 150, base: 220, slow: 320 } as const

/** Dokunma alanı alt sınırı (Apple 44 pt, Android 48 dp). */
export const MIN_TOUCH = 48

// P10d (plan §13): "Dynamic Type %200'e kadar düzen kırılmaz". 1.6 sınırı
// büyük yazı isteyen kullanıcıya istediğini vermiyordu; düğme satırları
// büyük yazıda alt alta geçer (mobile src/ui/action-row.tsx).
export const MAX_FONT_SCALE = 2
