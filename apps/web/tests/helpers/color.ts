import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// globals.css renklerini okuyan testlerin ortak araçları.

export function oklchToHex(L: number, C: number, h: number): string {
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

export function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

/** `text-x/65` gibi yarı saydam yazının zeminde göründüğü renk. */
export function blend(fg: string, bg: string, alpha: number): string {
  const mix = [1, 3, 5].map(i => Math.round(alpha * parseInt(fg.slice(i, i + 2), 16) + (1 - alpha) * parseInt(bg.slice(i, i + 2), 16)))
  return `#${mix.map(v => v.toString(16).padStart(2, '0').toUpperCase()).join('')}`
}

export const globalsCss = readFileSync(join(process.cwd(), 'app/globals.css'), 'utf8')
const block = (start: string) => {
  const from = globalsCss.slice(globalsCss.indexOf(start))
  return from.slice(0, from.indexOf('\n}'))
}
const blocks = { light: block(':root {'), dark: block('.dark {') }

/** `--ad` değişkeninin o temadaki #RRGGBB değeri; `var(--x)` izlenir. */
export function cssColor(scheme: 'light' | 'dark', name: string): string {
  const raw = new RegExp(`--${name}:\\s*([^;]+);`).exec(blocks[scheme])?.[1] ?? (scheme === 'dark' ? new RegExp(`--${name}:\\s*([^;]+);`).exec(blocks.light)?.[1] : undefined)
  if (!raw) throw new Error(`--${name} bulunamadı`)
  const ref = /^var\(--([\w-]+)\)$/.exec(raw)
  if (ref) return cssColor(scheme, ref[1])
  if (/^#[0-9a-f]{6}$/i.test(raw)) return raw.toUpperCase()
  const ok = /^oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)\)$/.exec(raw)
  if (!ok) throw new Error(`--${name} okunamadı: ${raw}`)
  return oklchToHex(Number(ok[1]), Number(ok[2]), Number(ok[3]))
}
