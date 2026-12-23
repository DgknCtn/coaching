import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// Yalnız simgesi olan düğmenin adı ekran okuyucuya yazılmalı; soluk (opacity)
// kart AA kontrastının altına düşüyor. axe turu ikisini de panelde buldu.
const ROOT = join(__dirname, '..')
const files = (dir: string): string[] =>
  readdirSync(join(ROOT, dir)).flatMap(name => {
    const path = join(dir, name)
    if (statSync(join(ROOT, path)).isDirectory()) return files(path)
    return path.endsWith('.tsx') ? [path] : []
  })
const panel = [...files('app/(dashboard)'), ...files('components')].filter(
  f => !/components\/(ui|marketing)\//.test(f)
)

/** `<Button …>` açılış etiketleri: süslü parantez içindeki `>` etiketi bitirmez. */
function buttons(source: string): { tag: string; body: string }[] {
  const out: { tag: string; body: string }[] = []
  for (const m of source.matchAll(/<Button\b/g)) {
    let i = m.index + m[0].length
    for (let depth = 0; i < source.length; i++) {
      const c = source[i]
      if (c === '{') depth++
      else if (c === '}') depth--
      else if (c === '>' && depth === 0) break
    }
    const tag = source.slice(m.index, i + 1)
    out.push({ tag, body: tag.endsWith('/>') ? '' : source.slice(i + 1, source.indexOf('</Button>', i)) })
  }
  return out
}

describe('panel erişilebilirliği (kaynak)', () => {
  it('yalnız simgesi olan her düğmenin adı var', () => {
    const adsiz = panel.flatMap(f =>
      buttons(readFileSync(join(ROOT, f), 'utf8'))
        .filter(b => /size=\{?"icon/.test(b.tag) && !/aria-label/.test(b.tag) && !/sr-only/.test(b.body))
        .map(b => `${relative('app/(dashboard)', f)}: ${b.body.trim().slice(0, 40)}`)
    )
    expect(adsiz).toEqual([])
  })

  it('biten iş soldurularak değil, üstü çizilerek gösterilir', () => {
    const soluk = panel.filter(f => /(done|submitted|finished) && '[^']*opacity-/.test(readFileSync(join(ROOT, f), 'utf8')))
    expect(soluk).toEqual([])
  })

  it('kitap haritasının adı olan karesi görsel rolünde', () => {
    const grid = readFileSync(join(ROOT, 'components/shared/book-map-grid.tsx'), 'utf8')
    const kareler = [...grid.matchAll(/<span\s[^>]*aria-label=\{label\}[^>]*>/g)].map(m => m[0])
    expect(kareler.length).toBeGreaterThan(0)
    expect(kareler.filter(k => !k.includes('role="img"'))).toEqual([])
  })

  it('içinde düğme olmayan yana kayan tablo klavyeyle kaydırılır', () => {
    for (const f of ['app/(dashboard)/teacher/students/[studentId]/haftalik-akis/flow-client.tsx', 'components/marketing/comparison-section.tsx']) {
      const kaynak = readFileSync(join(ROOT, f), 'utf8')
      expect(kaynak, f).toContain('<TableScroll')
      expect(kaynak, f).not.toMatch(/<div className="[^"]*overflow-x-auto[^"]*">\s*<table/)
    }
  })
})
