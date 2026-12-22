import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { REPO_ROOT } from './helpers/repo'

// MOBİL · HER ROLÜN EKRANLARI (docs/mobil-ux-plan.md §10).
//
// Yerleşimler sekmeleri ve ayrıntı başlıklarını features/panel-routes'tan
// çizer. Dosyası olup listede olmayan ekran başlığında dosya adıyla
// ("ogrenci-erisim") açılır; listede olup dosyası olmayan sekme uygulamayı
// düşürür. Yönlendirme davranışı: apps/mobile/tests/navigation.test.tsx.
const SRC = join(REPO_ROOT, 'apps/mobile/src')
type Screen = { name: string; title: string }
const { TABS, DETAILS } = (await import(join(SRC, 'features/panel-routes.ts'))) as Record<'TABS' | 'DETAILS', Record<string, Screen[]>>

const DIR = { teacher: '(teacher)', student: '(student)', parent: '(parent)', admin: 'yonetim' }
const names = (list: Screen[]) => list.map(s => s.name).sort()
const filesIn = (dir: string) =>
  readdirSync(join(SRC, 'app', dir))
    .filter(f => f.endsWith('.tsx') && f !== '_layout.tsx')
    .map(f => f.replace('.tsx', ''))
    .sort()
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(f => {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) return sources(p)
    return /\.tsx?$/.test(f) ? [p] : []
  })
}

describe('mobil rol ekranları', () => {
  it.each(Object.entries(DIR))('%s: liste dosyalarla aynı', (panel, dir) => {
    expect(names(TABS[panel])).toEqual(filesIn(`${dir}/(${panel}-tabs)`))
    expect(names(DETAILS[panel])).toEqual(filesIn(dir))
  })

  // Uzun ad beş sekmede ve büyük yazıda kesiliyordu ("Hata Deft…"); Android
  // çubuğu en çok beş sekme gösterir.
  it.each(Object.keys(DIR))('%s: en çok beş sekme, ad en çok 10 karakter', panel => {
    expect(TABS[panel].length).toBeLessThanOrEqual(5)
    expect(TABS[panel].filter(t => t.title.length > 10)).toEqual([])
  })

  // Başlık, geri düğmesi ve kenardan geri kaydırma yığının işidir. Tanıtımın
  // "Geri"si ekran değil slayt değiştirir; dev-ui yalnız geliştirmede açılır.
  it('hiçbir ekran kendi geri düğmesini çizmez', () => {
    const all = sources(SRC)
    expect(all.length).toBeGreaterThan(100)
    const code = (p: string) => readFileSync(p, 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, '')
    const own = all.filter(p => /BackLink|‹ ?\p{L}/u.test(code(p))).map(p => relative(SRC, p))
    expect(own.sort()).toEqual(['app/(onboarding)/tanitim.tsx', 'app/dev-ui.tsx'])
  })
})
