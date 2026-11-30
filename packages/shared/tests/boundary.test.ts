import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// PAYLAŞILAN PAKETİN SINIRI (docs/mobile-plan.md §3.1).
//
// Bu paketteki kod mobil uygulamanın paketine de girer, yani telefona
// iner. Sunucuya özel kod, web takma adları ve ortam değişkenleri burada
// olamaz: bir sır ya da servis istemcisi buraya sızarsa herkesin cihazına
// dağıtılmış olur.

const SRC = join(__dirname, '..', 'src')

const YASAK: Array<[RegExp, string]> = [
  [/from ['"]server-only['"]|import ['"]server-only['"]/, 'server-only'],
  [/from ['"]next(\/|['"])/, 'next/*'],
  [/from ['"]@\//, "web takma adı '@/…'"],
  [/supabase\/(server|service)/, 'sunucu ya da servis istemcisi'],
  [/process\.env/, 'process.env'],
  [/SERVICE_ROLE|STUDENT_LOGIN_SECRET|AI_GATEWAY_API_KEY|CRON_SECRET|IYZICO_/, 'sır adı'],
]

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? files(join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [join(dir, e.name)] : []
  )
}

describe('@iz/shared sınırı', () => {
  const all = files(SRC)
  it('taranacak dosya var', () => {
    expect(all.length).toBeGreaterThan(0)
  })
  it.each(YASAK)('yasak içerik yok: %s', (re, ad) => {
    const ihlal = all.filter(f => re.test(readFileSync(f, 'utf8')))
    expect(ihlal, `${ad} kullanan dosyalar`).toEqual([])
  })
})
