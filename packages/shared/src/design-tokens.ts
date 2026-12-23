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

// MARKA RENKLERİ (web-ux-plan §8, mobil-ux-plan §4.1). Web'de aynı adlarla
// CSS değişkeni (globals.css); eşlik ve kontrast testleri ikisini bağlar.
// Düğme ve metin rengi `primary` olarak kalır.
export const brandColors = {
  light: {
    /** Halka ve grafik. Üstüne ya da zemine metin yazılmaz. */
    brand: '#EC6528',
    /** İzin çizgisi. Krem zeminde `brand` 2,85 kalıyor; bu 3,07. */
    trail: '#E36126',
    /** İzin üstündeki onay işareti. */
    trailCheck: '#FFFFFF',
    /** İzin gelecek kısmı (süs; durum yazıyla da söylenir). */
    trailRest: '#E2D3C5',
    brandSurface: '#FBDCC9',
    brandSurfaceForeground: '#6E3A1D',
    /** Tanıtım, giriş ve öğrenci zemini; üstündeki kart ve ayırıcı. */
    canvasWarm: '#F6EFE8',
    cardWarm: '#FFFFFF',
    borderWarm: '#EFEAE4',
    mutedWarm: '#F1E9E0',
    /** Odak kartı ve kutlama. */
    celebrate: '#B8430F',
    celebrateForeground: '#FFFFFF',
    /** Palamutun gövdesi ve şapkası (çizim; sayısı yanında yazılır). */
    acorn: '#C98A4B',
    acornCap: '#7A4526',
  },
  dark: {
    brand: '#F0834E',
    trail: '#F0834E',
    trailCheck: '#14100D',
    trailRest: '#3B332C',
    brandSurface: '#3A2015',
    brandSurfaceForeground: '#F3C9B0',
    canvasWarm: '#14100D',
    cardWarm: '#211A15',
    borderWarm: '#332A23',
    mutedWarm: '#2A221C',
    celebrate: '#8A300A',
    celebrateForeground: '#FFFFFF',
    acorn: '#D9A066',
    acornCap: '#A0623A',
  },
} as const

export type BrandPalette = { [K in keyof (typeof brandColors)['light']]: string }

// DERS RENKLERİ: 8 ton ve bir nötr, sıra sabit. Renk körlüğü ayrımı komşu
// çiftlerde ölçüldü (ΔE ≥ 10). Yalnız yan şerit ve grafik için; metin rengi
// değildir. Hangi ders hangi ton: subject-tone.ts.
export const subjectColors = {
  light: {
    blue: '#257DE0',
    orange: '#EC6528',
    aqua: '#00B894',
    yellow: '#F2A600',
    magenta: '#EE7FAC',
    green: '#008A17',
    violet: '#6A4CE2',
    red: '#EC4647',
    neutral: '#8A8F99',
  },
  dark: {
    blue: '#338CED',
    orange: '#E76624',
    aqua: '#00A888',
    yellow: '#D28E05',
    magenta: '#E24D8B',
    green: '#0AAC23',
    violet: '#9887EF',
    red: '#EB6263',
    neutral: '#7C8089',
  },
} as const

export type SubjectTone = keyof (typeof subjectColors)['light']

/** 4'lük ızgara. */
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32 } as const

/**
 * sm–xl web'in --radius-* değerleri (rem × 16). Mobilde yüzeyin ölçüsü adından
 * bellidir: kart 20, düğme 16, çip 14, alt sayfa 28 (mobil-ux-plan §4.1).
 */
export const radius = { sm: 4, md: 6, lg: 8, xl: 12, chip: 14, button: 16, card: 20, sheet: 28, full: 999 } as const

/** Kart gölgesi iki katmanlı ve sıcak; koyu temada gölge yerine açık yüzey. */
export const shadows = {
  card: '0 1px 2px rgba(90, 58, 32, 0.08), 0 6px 18px rgba(90, 58, 32, 0.05)',
  raised: '0 2px 6px rgba(58, 32, 16, 0.10), 0 10px 28px rgba(58, 32, 16, 0.12)',
} as const

export const fonts = { heading: 'Bricolage Grotesque', text: 'Inter' } as const

/** Ekranda en çok 1 `heading` ve 3 yazı boyutu (mobil-ux-plan §4.2). */
export const type = {
  tab: { fontFamily: fonts.text, fontSize: 11, lineHeight: 14 },
  caption: { fontFamily: fonts.text, fontSize: 13, lineHeight: 18 },
  small: { fontFamily: fonts.text, fontSize: 14, lineHeight: 20 },
  body: { fontFamily: fonts.text, fontSize: 16, lineHeight: 24 },
  title: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 24, fontWeight: '600' as const },
  heading: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 32, fontWeight: '700' as const },
  hero: { fontFamily: fonts.heading, fontSize: 40, lineHeight: 46, fontWeight: '700' as const },
} as const

/** Hareket süreleri (ms). "Hareketi azalt" açıkken yalnız opaklık, `fast`. */
export const motion = { fast: 150, base: 220, slow: 320 } as const

/** Dokunma alanı alt sınırı (Apple 44 pt, Android 48 dp). */
export const MIN_TOUCH = 48

// P10d (plan §13): "Dynamic Type %200'e kadar düzen kırılmaz". 1.6 sınırı
// büyük yazı isteyen kullanıcıya istediğini vermiyordu; düğme satırları
// büyük yazıda alt alta geçer (mobile src/ui/action-row.tsx).
export const MAX_FONT_SCALE = 2
