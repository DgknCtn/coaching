import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readRepo } from './helpers/repo'

// DENETİM 2026-11 · O-07 (KVKK): gizlilik metni ürünün gerçek
// davranışını anlatmalı. Metindeki süreler kaynağıyla eşleşir; kaynak
// değişip metin değişmezse (ya da tersi) bu test kırılır.

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
/** JSX'teki satır kırılımlarını ve {' '} parçalarını düz metne indirger. */
const plain = (s: string) => s.replace(/\{' '\}/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ')

const page = plain(read('app/gizlilik/page.tsx'))

describe('gizlilik metni · yedekler', () => {
  it('gece yedeğinin saklama süresi iş akışıyla aynı', () => {
    const m = readRepo('.github/workflows/yedek.yml').match(/SAKLAMA_GUN=(\d+)/)
    expect(m, 'yedek.yml içinde SAKLAMA_GUN bulunamadı').not.toBeNull()
    const gun = m![1]
    expect(page).toMatch(/Yedekler: .*her gece şifrelenmiş bir kopyası/)
    expect(page).toMatch(new RegExp(`Her yedek ${gun} gün sonra kendiliğinden silinir`))
    expect(page).toMatch(new RegExp(`en fazla ${gun} gün daha yedeklerde`))
  })
})

// Kayda gerçekte ne girdiği tests/sentry-server.test.ts'te sınanıyor.
describe('gizlilik metni · hata kayıtları', () => {
  it('hangi hizmete, nereye ve ne kadar süreyle gittiğini söylüyor', () => {
    expect(page).toMatch(/Hata kayıtları: .*Kayda kimliğiniz, IP adresiniz ve yazdıklarınız eklenmez/)
    expect(page).toMatch(/Sentry hizmetinin Avrupa Birliği&apos;ndeki sunucularında en fazla 90 gün tutulur/)
  })
})

describe('gizlilik metni · fotoğraflar', () => {
  it('öğrenci ve çalışma alanı silmesinde fotoğrafın silindiğini söylüyor (166)', () => {
    expect(page).toMatch(/Kayıt, öğrenci ya da çalışma alanı silindiğinde fotoğraflar da depolama alanından silinir/)
    // Vaadin karşılığı: tetikleyici ve günlük temizlik işi.
    expect(readRepo('supabase/migrations/166_storage_cleanup_queue.sql')).toMatch(/AFTER DELETE ON public\.students/)
    expect(read('app/api/cron/hatirlatmalar/route.ts')).toMatch(/processStorageCleanup/)
  })
})
