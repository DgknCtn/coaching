// TASARIM TOKEN'LARI — web'in app/globals.css değerlerinden (oklch → sRGB).
// docs/mobile-plan.md §5.1. F1'de tam set (anlamsal renkler, tipografi,
// boşluk) packages/shared'e taşınıp web ile tek kaynaktan üretilecek.

export const colors = {
  light: { background: '#F9FAFB', foreground: '#13161D', primary: '#B8430F', muted: '#5F636C' },
  dark: { background: '#0C0D10', foreground: '#F0F2F4', primary: '#F0834E', muted: '#95989F' },
} as const

export type Scheme = keyof typeof colors
