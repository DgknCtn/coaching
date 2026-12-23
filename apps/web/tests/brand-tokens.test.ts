import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { brandColors } from '@iz/shared/design-tokens'
import { blend, contrast, cssColor, globalsCss } from './helpers/color'

// GÖRSEL DİL (web-ux-plan §8): marka renkleri ve başlık yazı tipi mobil ile
// aynı kaynaktan; kenar menüsü krem (K-W1); en küçük yazı 12 px.

const SCHEMES = ['light', 'dark'] as const
const kebab = (s: string) => s.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)

function tsxFiles(dir: string): string[] {
  return readdirSync(join(process.cwd(), dir), { recursive: true, encoding: 'utf8' })
    .filter(f => f.endsWith('.tsx'))
    .map(f => join(dir, f))
}
const sources = ['app', 'components'].flatMap(tsxFiles).map(file => ({ file, text: readFileSync(join(process.cwd(), file), 'utf8') }))

describe('marka renkleri mobil ile aynı', () => {
  it.each(SCHEMES.flatMap(s => Object.entries(brandColors[s]).map(([k, v]) => [s, kebab(k), v] as const)))('%s: --%s', (scheme, name, hex) => {
    expect(cssColor(scheme, name)).toBe(hex)
    expect(globalsCss).toContain(`--color-${name}: var(--${name});`)
  })
})

describe('kenar menüsü', () => {
  it('açık temada krem, koyu temada koyu', () => {
    expect(cssColor('light', 'sidebar')).toBe(brandColors.light.canvasWarm)
    expect(contrast(cssColor('dark', 'sidebar'), '#FFFFFF')).toBeGreaterThan(12)
  })

  const opacities = [...new Set(sources.flatMap(s => [...s.text.matchAll(/(?<!hover:)text-sidebar-foreground\/(\d+)/g)].map(m => Number(m[1]))))]
  it.each(SCHEMES)('%s temada soluk yazılar da okunur (AA)', scheme => {
    const [fg, bg] = [cssColor(scheme, 'sidebar-foreground'), cssColor(scheme, 'sidebar')]
    expect(opacities.length).toBeGreaterThan(0)
    for (const o of opacities) expect(contrast(blend(fg, bg, o / 100), bg), `/${o}`).toBeGreaterThanOrEqual(4.5)
  })
  it.each(SCHEMES)('%s temada seçili satır ve sayaç okunur (AA)', scheme => {
    expect(contrast(cssColor(scheme, 'sidebar-accent-foreground'), cssColor(scheme, 'sidebar-accent'))).toBeGreaterThanOrEqual(4.5)
    expect(contrast(cssColor(scheme, 'sidebar-primary-foreground'), cssColor(scheme, 'sidebar-primary'))).toBeGreaterThanOrEqual(4.5)
    expect(contrast(cssColor(scheme, 'sidebar-primary'), cssColor(scheme, 'sidebar'))).toBeGreaterThanOrEqual(4.5)
  })
})

describe('yazı', () => {
  it('başlıklar Bricolage Grotesque; Türkçe harfler için latin-ext', () => {
    const layout = sources.find(s => s.file === join('app', 'layout.tsx'))!.text
    expect(layout).toMatch(/Bricolage_Grotesque\(\{[^}]*subsets: \['latin', 'latin-ext'\][^}]*variable: '--font-bricolage'/)
    expect(globalsCss).toMatch(/--font-heading: var\(--font-bricolage\)/)
    expect(globalsCss).toMatch(/h1,\s*h2,\s*h3\s*\{\s*@apply font-heading;/)
  })

  it('12 pikselden küçük yazı yok', () => {
    const small = sources.flatMap(s => [...s.text.matchAll(/text-\[(\d+(?:\.\d+)?)px\]/g)].filter(m => Number(m[1]) < 12).map(m => `${s.file}: ${m[0]}`))
    expect(small).toEqual([])
  })
})
