import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { REPO_ROOT } from './helpers/repo'

// TELEFONDA YANA TAŞIRAN KALIPLAR (docs/web-ux-plan.md, H1–H3).
//
// Panel sayfaları hesap istediği için CI'da tarayıcıyla ölçülemez; taşma da
// çoğu zaman veriye bağlıdır (uzun kitap ya da konu adı) ve boş hesapta
// görünmez. Bekçi, taşmayı üreten iki kalıbı kaynakta arar. Herkese açık
// sayfaları e2e/tasma.spec.ts tarayıcıda ölçer.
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

  // `sm:grid-cols-2` telefon için bir şey söylemez: sütun içeriğe göre
  // genişler ve `truncate` işe yaramaz, uzun ad kartı ekranın dışına iter.
  // `grid-cols-1` sütunu ekranla sınırlar.
  it('panelde duyarlı grid telefon sütununu da tanımlar', () => {
    const missing = sources('app/(dashboard)', 'components')
      .filter(file => !/^components\/(marketing|admin)\//.test(file))
      .flatMap(file =>
        [...read(file).matchAll(/(["'`])((?:(?!\1)[^\\\n])+)\1/g)].flatMap(match => {
          const classes = match[2].split(/\s+/)
          const responsive = classes.includes('grid') && classes.some(c => /^[^\s:]+:grid-cols-/.test(c))
          return responsive && !classes.some(c => c.startsWith('grid-cols-')) ? [`${file}: ${match[2]}`] : []
        })
      )
    expect(missing).toEqual([])
  })
})
