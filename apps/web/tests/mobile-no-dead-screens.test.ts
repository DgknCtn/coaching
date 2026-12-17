import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { REPO_ROOT } from './helpers/repo'

// MOBİL · "HİÇ ÖLÜ EKRAN YOK" (mobile-app-plan §1 ilke 4, P10).
//
// Sorgu kullanan her ekran hata ve bağlantı-yok durumunu ele almalı.
// Yoksa iki şey olur: çevrimdışında TanStack sorguyu duraklatır ve
// "Yükleniyor…" hiç bitmez; ya da hata boş veri gibi görünür ("Henüz bir
// akış yok" — oysa veri var, yalnız yüklenemedi).
//
// Ele alma yolları: `queryFallback(` (apps/mobile/src/ui/query-fallback.tsx)
// ya da açık bir `isError` dalı.
//
// BEKLEYENLER listesi yalnız KÜÇÜLÜR: bir ekranı düzelten onu buradan da
// siler; yeni ekran bu listeye eklenemez.
const BEKLEYENLER = new Set<string>([
  // P10a ile hepsi düzeltildi (17.12.2026). Bu liste bir daha büyümez.
])
/** Sorgu verisi isteğe bağlı olan formlar: veri gelmese de ekran çalışır. */
const MUAF: Record<string, string> = {
  'src/app/(student)/soru.tsx': 'soru kaydı formu; ders listesi gelmezse serbest metin girilir',
  'src/app/(student)/hata-yeni.tsx': 'hata kaydı formu; ders/kitap seçenekleri gelmezse serbest metin girilir (kayıt çevrimdışı kuyruğa da yazılır)',
}

const MOBILE = join(REPO_ROOT, 'apps/mobile')
function screens(dir: string): string[] {
  return readdirSync(dir).flatMap(e => {
    const p = join(dir, e)
    if (statSync(p).isDirectory()) return screens(p)
    return e.endsWith('.tsx') && e !== '_layout.tsx' ? [relative(MOBILE, p)] : []
  })
}

const all = screens(join(MOBILE, 'src/app'))
const usesQuery = (src: string) => /\bq\.data\b|\.isPending\b|\buse[A-Z]\w*\(\)\.data\b/.test(src)
const handles = (src: string) => /queryFallback\(|\bisError\b/.test(src)

describe('mobil ekranlar hata/bağlantı-yok durumunu ele alır', () => {
  it('tarama ekran buldu', () => {
    expect(all.length).toBeGreaterThan(30)
  })

  it('yeni ölü ekran yok', () => {
    const dead = all.filter(f => {
      const src = readFileSync(join(MOBILE, f), 'utf8')
      return usesQuery(src) && !handles(src) && !BEKLEYENLER.has(f) && !(f in MUAF)
    })
    expect(dead, 'Bu ekranlar sorgu kullanıyor ama hata/bağlantı-yok durumunu ele almıyor: queryFallback(q) ekleyin').toEqual([])
  })

  it('bekleyenler listesi güncel: düzelen ekran listeden silinmeli', () => {
    const fixed = [...BEKLEYENLER].filter(f => handles(readFileSync(join(MOBILE, f), 'utf8')))
    expect(fixed, 'Bu ekranlar artık durumu ele alıyor; BEKLEYENLER listesinden silin').toEqual([])
  })
})
