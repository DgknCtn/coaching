import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { REPO_ROOT } from './helpers/repo'

// TELEFONDA YANA TAŞIRAN KALIPLAR (docs/web-ux-plan.md, H1–H3).
//
// Panel sayfaları hesap istediği için CI'da tarayıcıyla ölçülemez. Bekçi,
// taşmayı üreten kalıbı kaynakta arar. Herkese açık sayfaları
// e2e/tasma.spec.ts tarayıcıda ölçer.
const WEB = join(REPO_ROOT, 'apps/web')

function sources(...dirs: string[]) {
  return dirs.flatMap(dir =>
    readdirSync(join(WEB, dir), { recursive: true, encoding: 'utf8' })
      .filter(file => file.endsWith('.tsx'))
      .map(file => join(dir, file))
  )
}

const read = (file: string) => readFileSync(join(WEB, file), 'utf8')

describe('telefonda yana taşma', () => {
  // `sr-only` metin `position: absolute`tür. Kaydırma kabı `relative`
  // değilse metin kaba değil sayfaya tutunur, kabın kesmesinden kaçar ve
  // bütün sayfayı yana kaydırır.
  it('sr-only metin geçen dosyada yatay kaydırma kabı relative', () => {
    const missing = sources('app', 'components').flatMap(file => {
      const text = read(file)
      if (!text.includes('sr-only')) return []
      return text
        .split('\n')
        .flatMap((line, i) =>
          /overflow-x-(auto|scroll)/.test(line) && !/\brelative\b/.test(line) ? [`${file}:${i + 1}`] : []
        )
    })
    expect(missing).toEqual([])
  })
})
