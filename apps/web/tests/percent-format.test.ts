import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { REPO_ROOT } from './helpers/repo'

const WEB = join(REPO_ROOT, 'apps/web')

const sources = ['app', 'components', 'lib'].flatMap(dir =>
  readdirSync(join(WEB, dir), { recursive: true, encoding: 'utf8' })
    .filter(file => /\.tsx?$/.test(file))
    .map(file => join(dir, file))
)

// Yüzde metni sayılmayanlar: satır içi stil (`width: ${x}%`) ve arama kalıbı
// (`ilike.%${q}%`). Satır numarası kaymasın diye boşlukla örtülür.
const NOT_TEXT = /style=\{\{[\s\S]*?\}\}|ilike\.%\$\{\w+\}%/g
const blank = (match: string) => match.replace(/[^\n]/g, ' ')

describe('yüzde yazımı', () => {
  // Aynı ekranda hem "0%" hem "%0" yazıyordu. Ekrana giden her yüzde
  // formatPercent'ten geçer.
  it('elle yazılmış yüzde yok', () => {
    const manual = sources.flatMap(file => {
      const text = readFileSync(join(WEB, file), 'utf8').replace(NOT_TEXT, blank)
      return [...text.matchAll(/\}\s?%|%\s*\$?\{/g)].map(
        match => `${file}:${text.slice(0, match.index).split('\n').length}`
      )
    })
    expect(manual).toEqual([])
  })
})
