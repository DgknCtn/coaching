import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { REPO_ROOT } from './helpers/repo'

// MOBİLDE SATIŞ YOK (Apple 3.1.1 / 3.1.1(a), Play Ödemeler; docs/mobile-plan.md §4.1).
//
// Türkiye mağazasında uygulama ve meta verisi IAP dışı satın almaya
// yönlendiren düğme, bağlantı ya da çağrı içeremez. Kararımız (K-01 A):
// uygulamada fiyat, plan, abonelik, "yükselt", "web'den satın al" yok.
// Öğretmenin öğrenciden aldığı ders ücreti (ödemeler, ödeme bildirimi)
// gerçek dünyadaki bir hizmettir ve bu kuralın konusu değildir.

const SRC = join(REPO_ROOT, 'apps/mobile/src')
const YASAK = /satın al|satın alın|fiyat|₺|\babonelik|yükselt|lisans al|lisansınızı|deneme süre|plan seç|ücretli plan|premium|\bpro plan|kurulum\/odeme|ayarlar\/abonelik|\/iade|mesafeli-satis/i

function files(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? files(join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [join(dir, e.name)] : []
  )
}

describe('mobil uygulamada satış ifadesi yok', () => {
  const all = files(SRC)
  it('taranacak dosya var', () => {
    expect(all.length).toBeGreaterThan(10)
  })
  it('yasak ifade geçmiyor (yorumlar dahil değil)', () => {
    const ihlal = all.flatMap(f =>
      readFileSync(f, 'utf8')
        .split('\n')
        .map((line, i) => ({ line, i }))
        .filter(({ line }) => !line.trim().startsWith('//') && !line.trim().startsWith('*'))
        .filter(({ line }) => YASAK.test(line))
        .map(({ line, i }) => `${f.replace(REPO_ROOT + '/', '')}:${i + 1}: ${line.trim()}`)
    )
    expect(ihlal).toEqual([])
  })
})

// MAĞAZA METNİ (apps/mobile/store.config.json → EAS metadata, App Store;
// apps/mobile/store/play-listing.tr.json → Play Console'a elle). Meta veri
// de satış/yönlendirme içeremez ve mağaza karakter sınırlarına uymalıdır.
describe('mağaza metni', () => {
  const apple = JSON.parse(readFileSync(join(REPO_ROOT, 'apps/mobile/store.config.json'), 'utf8')).apple.info.tr
  const play = JSON.parse(readFileSync(join(REPO_ROOT, 'apps/mobile/store/play-listing.tr.json'), 'utf8'))

  it('satış ifadesi yok', () => {
    const metin = [apple.title, apple.subtitle, apple.description, apple.promoText, apple.releaseNotes, ...apple.keywords, play.title, play.shortDescription, play.fullDescription]
    expect(metin.filter((t: string) => YASAK.test(t))).toEqual([])
  })

  it('App Store sınırları', () => {
    expect(apple.title.length).toBeLessThanOrEqual(30)
    expect(apple.subtitle.length).toBeLessThanOrEqual(30)
    expect(apple.keywords.join(',').length).toBeLessThanOrEqual(100)
    expect(apple.promoText.length).toBeLessThanOrEqual(170)
    expect(apple.description.length).toBeLessThanOrEqual(4000)
    for (const u of [apple.supportUrl, apple.privacyPolicyUrl]) expect(u).toMatch(/^https:\/\//)
  })

  it('Google Play sınırları', () => {
    expect(play.title.length).toBeLessThanOrEqual(30)
    expect(play.shortDescription.length).toBeLessThanOrEqual(80)
    expect(play.fullDescription.length).toBeLessThanOrEqual(4000)
  })

  it('destek ve gizlilik sayfaları web uygulamasında var', () => {
    expect(existsSync(join(REPO_ROOT, 'apps/web/app/destek-mobil'))).toBe(true)
    expect(existsSync(join(REPO_ROOT, 'apps/web/app/gizlilik'))).toBe(true)
  })
})
