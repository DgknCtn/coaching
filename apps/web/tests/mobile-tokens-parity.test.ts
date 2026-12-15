import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readRepo } from './helpers/repo'

// MOBİL RENKLER WEB İLE AYNI (docs/mobile-plan.md §5.1).
//
// packages/shared/src/design-tokens.ts (mobilin tek kaynağı) değerleri web'in globals.css oklch
// değerlerinden çevrildi. Bu test aynı dönüşümü yapar: web'de bir renk
// değişip mobilde değişmezse (ya da tersi) kırılır. Ayrıca metin
// renklerinin zemine karşı WCAG AA kontrastını (≥ 4.5:1) ölçer.

function oklchToHex(L: number, C: number, h: number): string {
  const a = C * Math.cos((h * Math.PI) / 180)
  const b = C * Math.sin((h * Math.PI) / 180)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
  const enc = (x: number) => {
    const v = Math.max(0, Math.min(1, x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055))
    return Math.round(v * 255).toString(16).padStart(2, '0').toUpperCase()
  }
  return `#${lin.map(enc).join('')}`
}

const css = readFileSync(join(process.cwd(), 'app/globals.css'), 'utf8')
const light = css.slice(css.indexOf(':root {'), css.indexOf('.dark {'))
const darkStart = css.slice(css.indexOf('.dark {'))
const dark = darkStart.slice(0, darkStart.indexOf('}'))
const tokens = readRepo('packages/shared/src/design-tokens.ts')

function cssHex(block: string, name: string): string {
  const m = new RegExp(`--${name}:\\s*oklch\\(([\\d.]+)\\s+([\\d.]+)\\s+([\\d.]+)\\)`).exec(block)
  if (!m) throw new Error(`--${name} bulunamadı`)
  return oklchToHex(Number(m[1]), Number(m[2]), Number(m[3]))
}

function mobileHex(scheme: 'light' | 'dark', key: string): string {
  const block = tokens.slice(tokens.indexOf(`${scheme}: {`))
  const m = new RegExp(`${key}: '(#[0-9A-F]{6})'`).exec(block)
  if (!m) throw new Error(`${scheme}.${key} bulunamadı`)
  return m[1]
}

const PAIRS: Array<[string, string]> = [
  ['background', 'background'],
  ['foreground', 'foreground'],
  ['card', 'card'],
  ['primary', 'primary'],
  ['primary-foreground', 'primaryForeground'],
  ['muted', 'muted'],
  ['muted-foreground', 'mutedForeground'],
  ['destructive', 'destructive'],
  ['success', 'success'],
  ['warning', 'warning'],
  ['secondary', 'secondary'],
  ['destructive-foreground', 'destructiveForeground'],
  ['destructive-subtle', 'destructiveSubtle'],
  ['success-foreground', 'successForeground'],
  ['success-subtle', 'successSubtle'],
  ['warning-foreground', 'warningForeground'],
  ['warning-subtle', 'warningSubtle'],
  ['info', 'info'],
  ['info-foreground', 'infoForeground'],
  ['info-subtle', 'infoSubtle'],
]

function luminance(hex: string): number {
  const ch = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  const [r, g, b] = ch.map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

describe("mobil renk token'ları web ile aynı", () => {
  it.each(PAIRS)('açık tema: --%s', (cssName, key) => {
    expect(mobileHex('light', key)).toBe(cssHex(light, cssName))
  })
  it.each(PAIRS)('koyu tema: --%s', (cssName, key) => {
    expect(mobileHex('dark', key)).toBe(cssHex(dark, cssName))
  })
})

describe('metin kontrastı WCAG AA', () => {
  it.each(['light', 'dark'] as const)('%s', scheme => {
    const bg = mobileHex(scheme, 'background')
    for (const key of ['foreground', 'mutedForeground']) {
      expect(contrast(mobileHex(scheme, key), bg), key).toBeGreaterThanOrEqual(4.5)
    }
    expect(contrast(mobileHex(scheme, 'primaryForeground'), mobileHex(scheme, 'primary'))).toBeGreaterThanOrEqual(4.5)
    // Durum rozetleri: açık zemin üstünde metin.
    for (const tone of ['destructive', 'success', 'warning', 'info']) {
      expect(contrast(mobileHex(scheme, `${tone}Foreground`), mobileHex(scheme, `${tone}Subtle`)), tone).toBeGreaterThanOrEqual(4.5)
    }
  })
})
